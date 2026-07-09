import { useEffect, useMemo, useState } from "react";
import {
  listForeshadows,
  createForeshadow,
  deleteForeshadow,
  resolveForeshadow,
  suggestForeshadow,
  listChapters,
} from "../api/client";
import { AnimatePresence } from "framer-motion";
import { useConfirm } from "./ConfirmProvider";
import Modal from "./Modal";

export default function ForeshadowBoard({ projectId, onError }) {
  const confirm = useConfirm();
  const [items, setItems] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [search, setSearch] = useState("");
  const [sortDesc, setSortDesc] = useState(true); // 默认倒序：最新在最上
  const [addForm, setAddForm] = useState(null); // {description, planted_chapter_id}
  const [resolveTarget, setResolveTarget] = useState(null); // {fs, chapterId}
  const [suggest, setSuggest] = useState({});

  async function load() {
    try {
      const [fs, chs] = await Promise.all([
        listForeshadows(projectId),
        listChapters(projectId),
      ]);
      setItems(fs);
      setChapters(chs);
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const chapterLabel = (id) => {
    const c = chapters.find((x) => x.id === id);
    return c ? `第${c.order}章 ${c.title || ""}` : id ? `#${id}` : "—";
  };

  // 搜索 + 排序
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let arr = items.filter((f) => !q || (f.description || "").toLowerCase().includes(q));
    arr = [...arr].sort((a, b) => {
      const av = a.created_at || "";
      const bv = b.created_at || "";
      return sortDesc ? bv.localeCompare(av) : av.localeCompare(bv);
    });
    return arr;
  }, [items, search, sortDesc]);
  const pending = filtered.filter((f) => f.status !== "resolved");
  const resolved = filtered.filter((f) => f.status === "resolved");

  async function submitAdd() {
    if (!addForm.description.trim()) {
      onError("请填写伏笔描述");
      return;
    }
    try {
      await createForeshadow(projectId, {
        description: addForm.description.trim(),
        planted_chapter_id: addForm.planted_chapter_id || null,
      });
      setAddForm(null);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function submitResolve() {
    if (!resolveTarget.chapterId) {
      onError("请选择回收章节");
      return;
    }
    try {
      await resolveForeshadow(projectId, resolveTarget.fs.id, {
        resolved_chapter_id: Number(resolveTarget.chapterId),
      });
      setResolveTarget(null);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function remove(id) {
    if (!(await confirm({ title: "删除伏笔", message: "确定删除该伏笔吗？" }))) return;
    try {
      await deleteForeshadow(projectId, id);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function getSuggestion(fs) {
    setSuggest((s) => ({ ...s, [fs.id]: { loading: true, text: s[fs.id]?.text } }));
    onError("");
    try {
      const r = await suggestForeshadow(projectId, fs.id);
      setSuggest((s) => ({ ...s, [fs.id]: { loading: false, text: r.suggestion } }));
    } catch (e) {
      setSuggest((s) => ({ ...s, [fs.id]: { loading: false, text: "" } }));
      onError(e.friendlyMessage);
    }
  }
  function closeSuggestion(id) {
    setSuggest((s) => {
      const n = { ...s };
      delete n[id];
      return n;
    });
  }

  const Card = ({ f }) => {
    const sg = suggest[f.id];
    return (
      <div className="card">
        <div>{f.description}</div>
        <div className="muted" style={{ marginTop: 6 }}>
          埋设：{chapterLabel(f.planted_chapter_id)}
          {f.status === "resolved" && <> ｜ 回收：{chapterLabel(f.resolved_chapter_id)}</>}
        </div>
        <div className="toolbar" style={{ marginTop: 8, marginBottom: 0 }}>
          {f.status !== "resolved" && (
            <button
              className="primary"
              onClick={() => setResolveTarget({ fs: f, chapterId: "" })}
            >
              标记已回收
            </button>
          )}
          <button onClick={() => getSuggestion(f)} disabled={sg?.loading}>
            {sg?.loading ? "生成中…" : "💡 AI 修改建议"}
          </button>
          <button className="danger" onClick={() => remove(f.id)}>
            删除
          </button>
        </div>
        {sg && (sg.loading || sg.text) && (
          <div className="fs-suggestion">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>AI 修改建议</strong>
              {!sg.loading && (
                <button className="del" onClick={() => closeSuggestion(f.id)}>
                  ✕
                </button>
              )}
            </div>
            {sg.loading ? (
              <div className="spinner">正在结合剧情生成建议…</div>
            ) : (
              <div className="fs-suggestion-text">{sg.text}</div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <div className="toolbar">
        <input
          style={{ flex: 1, minWidth: 200 }}
          placeholder="🔍 搜索伏笔（按描述关键词过滤）"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button onClick={() => setSortDesc((v) => !v)} title="切换正序/倒序">
          {sortDesc ? "↓ 倒序（最新在前）" : "↑ 正序（最早在前）"}
        </button>
        <button className="primary" onClick={() => setAddForm({ description: "", planted_chapter_id: "" })}>
          + 添加伏笔
        </button>
      </div>

      <div className="board">
        <div className="board-col">
          <h3>🕳️ 待回收（{pending.length}）</h3>
          {pending.map((f) => (
            <Card key={f.id} f={f} />
          ))}
          {pending.length === 0 && <div className="muted">暂无待回收伏笔</div>}
        </div>
        <div className="board-col">
          <h3>✅ 已回收（{resolved.length}）</h3>
          {resolved.map((f) => (
            <Card key={f.id} f={f} />
          ))}
          {resolved.length === 0 && <div className="muted">暂无已回收伏笔</div>}
        </div>
      </div>

      {/* 新增伏笔弹窗 */}
      <AnimatePresence>
        {addForm && (
          <Modal key="fs-add" title="添加伏笔" onClose={() => setAddForm(null)}>
            <div className="field">
              <label>伏笔描述 *</label>
              <textarea
                rows={3}
                autoFocus
                value={addForm.description}
                placeholder="描述这个伏笔（暗示 / 悬念 / 未解释的细节…）"
                onChange={(e) => setAddForm({ ...addForm, description: e.target.value })}
              />
            </div>
            <div className="field">
              <label>埋设章节（选填）</label>
              <select
                value={addForm.planted_chapter_id}
                onChange={(e) =>
                  setAddForm({ ...addForm, planted_chapter_id: e.target.value })
                }
              >
                <option value="">（不指定）</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    第{c.order}章 {c.title || "未命名"}
                  </option>
                ))}
              </select>
            </div>
            <div className="modal-actions">
              <button onClick={() => setAddForm(null)}>取消</button>
              <button className="primary" onClick={submitAdd}>
                添加
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* 标记回收弹窗（章节下拉，替代原生 prompt）*/}
      <AnimatePresence>
        {resolveTarget && (
          <Modal
            key="fs-resolve"
            title="标记已回收"
            subtitle="选择这个伏笔在哪一章回收"
            onClose={() => setResolveTarget(null)}
          >
            <div className="muted" style={{ marginBottom: 10 }}>
              伏笔：{resolveTarget.fs.description}
            </div>
            <div className="field">
              <label>回收章节 *</label>
              <select
                value={resolveTarget.chapterId}
                autoFocus
                onChange={(e) =>
                  setResolveTarget({ ...resolveTarget, chapterId: e.target.value })
                }
              >
                <option value="">请选择章节…</option>
                {chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    第{c.order}章 {c.title || "未命名"}
                  </option>
                ))}
              </select>
            </div>
            {chapters.length === 0 && (
              <div className="hint">还没有章节，请先在「章节写作」里创建章节。</div>
            )}
            <div className="modal-actions">
              <button onClick={() => setResolveTarget(null)}>取消</button>
              <button className="primary" onClick={submitResolve}>
                确定回收
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
