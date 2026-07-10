import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  listChapters,
  createChapter,
  updateChapter,
  deleteChapter,
  reorderChapters,
  uploadChapters,
  analyzeProject,
  extractProject,
  extractFromText,
  listVolumes,
  createVolume,
  updateVolume,
  deleteVolume,
} from "../api/client";
import { useConfirm } from "./ConfirmProvider";

const Ctx = createContext(null);
export function useChapterWorkspace() {
  return useContext(Ctx);
}

// 记住「上次打开的章节」的 localStorage key（按项目区分）
const lastChapterKey = (pid) => `ncs-last-chapter-${pid}`;

export function ChapterWorkspaceProvider({ projectId, onError, children }) {
  const confirm = useConfirm();
  const [chapters, setChapters] = useState([]);
  const [volumes, setVolumes] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState({ title: "", content: "" });
  const [issues, setIssues] = useState(null); // null=未检测, []=无问题
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractSummary, setExtractSummary] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInput = useRef(null);
  const textareaRef = useRef(null);

  async function load(selectFirst = false) {
    if (!projectId) {
      setChapters([]);
      setVolumes([]);
      return [];
    }
    try {
      const [data, vols] = await Promise.all([
        listChapters(projectId),
        listVolumes(projectId),
      ]);
      setChapters(data);
      setVolumes(vols);

      if (selectFirst) {
        // 恢复「上次打开的章节」——但必须校验该 id 仍存在，避免失效 id 触发「章节X不存在」
        const savedId = Number(localStorage.getItem(lastChapterKey(projectId)));
        const restored = data.find((c) => c.id === savedId);
        if (restored) {
          selectChapter(restored);
        } else {
          localStorage.removeItem(lastChapterKey(projectId)); // 清掉失效缓存
          if (data.length) selectChapter(data[0]);
          else clearSelection();
        }
      } else {
        // 自愈：若当前选中章节已不存在（被删/库重置），改选第一章或清空，绝不残留失效 id
        setActiveId((prev) => {
          if (prev != null && data.some((c) => c.id === prev)) return prev;
          const first = data[0];
          if (first) {
            setDraft({ title: first.title || "", content: first.content || "" });
            localStorage.setItem(lastChapterKey(projectId), String(first.id));
            return first.id;
          }
          setDraft({ title: "", content: "" });
          return null;
        });
      }
      return data;
    } catch (e) {
      onError(e.friendlyMessage);
      return [];
    }
  }

  // ---- 卷操作 ----
  async function handleNewVolume(title = "新建卷") {
    try {
      await createVolume(projectId, { title: title.trim() || "新建卷" });
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function handleRenameVolume(id, title) {
    try {
      await updateVolume(projectId, id, { title });
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function handleDeleteVolume(id) {
    const ok = await confirm({
      title: "删除卷",
      message: "删除这一卷？卷内章节不会被删除，会移动到「未分卷」。",
    });
    if (!ok) return;
    try {
      await deleteVolume(projectId, id);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  // 在指定卷下新建章节（volumeId 为 null 表示未分卷）
  async function handleNewChapter(volumeId = null) {
    try {
      const ch = await createChapter(projectId, {
        title: "新章节",
        content: "",
        volume_id: volumeId,
      });
      await load();
      selectChapter(ch);
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  useEffect(() => {
    setActiveId(null);
    setIssues(null);
    setExtractSummary(null);
    setDraft({ title: "", content: "" });
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  function selectChapter(ch) {
    setActiveId(ch.id);
    setDraft({ title: ch.title || "", content: ch.content || "" });
    // 注意：不清空 issues / extractSummary —— 检测结果与提取内容是「项目级」常驻展示，
    // 切换不同章节时不应丢失，方便对照不同章节正文核对（仅切换项目时才重置）
    localStorage.setItem(lastChapterKey(projectId), String(ch.id));
  }

  function clearSelection() {
    setActiveId(null);
    setDraft({ title: "", content: "" });
    localStorage.removeItem(lastChapterKey(projectId));
  }

  async function handleNew() {
    try {
      const ch = await createChapter(projectId, { title: "新章节", content: "" });
      await load();
      selectChapter(ch);
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function handleSave() {
    if (activeId === null) return;
    setSaving(true);
    try {
      await updateChapter(projectId, activeId, draft);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id, e) {
    if (e) e.stopPropagation();
    const ok = await confirm({
      title: "删除章节",
      message: "确定删除这一章吗？此操作不可恢复。",
    });
    if (!ok) return;
    try {
      await deleteChapter(projectId, id);
      if (id === activeId) clearSelection();
      await load();
    } catch (err) {
      onError(err.friendlyMessage);
    }
  }

  async function doUpload(files) {
    if (!files.length) return;
    setUploading(true);
    onError("");
    try {
      await uploadChapters(projectId, files);
      await load();
    } catch (err) {
      onError(err.friendlyMessage);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function handleAnalyze() {
    if (chapters.length === 0) return;
    setAnalyzing(true);
    onError("");
    try {
      if (activeId !== null) await updateChapter(projectId, activeId, draft); // 先存当前编辑
      const result = await analyzeProject(projectId); // 全文检测
      setIssues(result);
    } catch (err) {
      onError(err.friendlyMessage);
    } finally {
      setAnalyzing(false);
    }
  }

  function summarize(res) {
    return {
      characters: res.characters.length,
      relationships: res.relationships.length,
      world_settings: res.world_settings.length,
      foreshadows: res.foreshadows.length,
    };
  }

  async function handleExtract() {
    if (chapters.length === 0) return;
    setExtracting(true);
    setExtractSummary(null);
    onError("");
    try {
      if (activeId !== null) await updateChapter(projectId, activeId, draft);
      const res = await extractProject(projectId); // 全文提取
      setExtractSummary(summarize(res));
    } catch (err) {
      onError(err.friendlyMessage);
    } finally {
      setExtracting(false);
    }
  }

  // ---- 保存新的章节顺序 / 归属卷 ----
  // orderedChapters: 期望的全局顺序（每个元素含 id 与 volume_id）
  async function saveChapterOrder(orderedChapters) {
    const items = orderedChapters.map((c, idx) => ({
      id: c.id,
      order: idx + 1,
      volume_id: c.volume_id ?? null,
    }));
    // 乐观更新
    setChapters(orderedChapters.map((c, idx) => ({ ...c, order: idx + 1 })));
    try {
      const updated = await reorderChapters(projectId, items);
      setChapters(updated);
    } catch (err) {
      onError(err.friendlyMessage);
      load();
    }
  }

  const value = {
    projectId,
    onError,
    chapters,
    volumes,
    activeId,
    draft,
    setDraft,
    issues,
    saving,
    analyzing,
    extracting,
    extractSummary,
    uploading,
    dragActive,
    setDragActive,
    fileInput,
    textareaRef,
    load,
    selectChapter,
    handleNew,
    handleNewChapter,
    handleNewVolume,
    handleRenameVolume,
    handleDeleteVolume,
    handleSave,
    handleDelete,
    doUpload,
    handleAnalyze,
    handleExtract,
    saveChapterOrder,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
