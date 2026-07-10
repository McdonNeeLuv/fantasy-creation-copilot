import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useChapterWorkspace } from "./ChapterWorkspace";
import QuickAddModal from "./QuickAddModal";
import ChapterFunctions from "./ChapterFunctions";
import Modal from "./Modal";

function buildGroups(volumes, chapters) {
  const byVol = new Map();
  for (const c of chapters) {
    const k = c.volume_id ?? "none";
    if (!byVol.has(k)) byVol.set(k, []);
    byVol.get(k).push(c);
  }
  for (const arr of byVol.values()) arr.sort((a, b) => a.order - b.order);
  const groups = [];
  for (const v of [...volumes].sort((a, b) => a.order - b.order)) {
    groups.push({ key: String(v.id), volume: v, chapters: byVol.get(v.id) || [] });
  }
  const none = byVol.get("none") || [];
  if (volumes.length > 0 || none.length > 0) {
    groups.push({ key: "none", volume: null, chapters: none });
  }
  return groups;
}

export default function ChaptersMain() {
  const ws = useChapterWorkspace();
  const {
    projectId,
    chapters,
    volumes,
    activeId,
    draft,
    setDraft,
    saving,
    uploading,
    dragActive,
    setDragActive,
    fileInput,
    textareaRef,
    selectChapter,
    handleNewChapter,
    handleNewVolume,
    handleRenameVolume,
    handleDeleteVolume,
    handleSave,
    handleDelete,
    doUpload,
    saveChapterOrder,
  } = ws;

  const [popover, setPopover] = useState(null);
  const [quickAdd, setQuickAdd] = useState(null);
  const [flash, setFlash] = useState("");
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [newMenu, setNewMenu] = useState(false);
  const [dragOverKey, setDragOverKey] = useState(null);
  const [dragOverChapter, setDragOverChapter] = useState(null);
  const [editingVol, setEditingVol] = useState(null); // {id, title}
  const [showNewVol, setShowNewVol] = useState(false);
  const [volTitle, setVolTitle] = useState("");
  const [selected, setSelected] = useState(() => new Set()); // 多选的章节 id
  const dragIds = useRef([]);

  function toggleSelect(id, e) {
    e.stopPropagation();
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }
  const clearSelection = () => setSelected(new Set());

  const groups = useMemo(() => buildGroups(volumes, chapters), [volumes, chapters]);
  const hasVolumes = volumes.length > 0;

  function toggleCollapse(key) {
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });
  }

  // ---- 章节拖拽（支持多选批量 + 跨卷移动）----
  // sourceIds 按当前展示顺序移动到目标卷的 beforeId 位置之前（beforeId 为空=末尾）
  function moveChapters(sourceIds, targetKey, beforeId) {
    const idSet = new Set(sourceIds);
    const gs = buildGroups(volumes, chapters).map((g) => ({
      ...g,
      chapters: [...g.chapters],
    }));
    // 按展示顺序收集被移动的章节，并从各组移除
    const moving = [];
    for (const g of gs) {
      for (const c of g.chapters) if (idSet.has(c.id)) moving.push(c);
      g.chapters = g.chapters.filter((c) => !idSet.has(c.id));
    }
    if (!moving.length) return;
    const newVolId = targetKey === "none" ? null : Number(targetKey);
    const target = gs.find((g) => g.key === targetKey);
    if (!target) return;
    let idx = target.chapters.length;
    if (beforeId != null && !idSet.has(beforeId)) {
      const bi = target.chapters.findIndex((c) => c.id === beforeId);
      if (bi >= 0) idx = bi;
    }
    target.chapters.splice(idx, 0, ...moving.map((c) => ({ ...c, volume_id: newVolId })));
    const flat = [];
    for (const g of gs) for (const c of g.chapters) flat.push(c);
    saveChapterOrder(flat);
  }

  function beginDrag(chId) {
    // 拖动一个已选中的章节 → 带上整批选中；否则只拖它自己
    dragIds.current =
      selected.has(chId) && selected.size > 1 ? [...selected] : [chId];
  }

  function onChapterDrop(e, groupKey, beforeId) {
    e.preventDefault();
    e.stopPropagation();
    setDragOverKey(null);
    setDragOverChapter(null);
    const ids = dragIds.current;
    dragIds.current = [];
    if (ids && ids.length) {
      moveChapters(ids, groupKey, beforeId);
      if (ids.length > 1) clearSelection();
    }
  }

  function moveSelectedTo(targetKey) {
    if (!selected.size) return;
    moveChapters([...selected], targetKey, null);
    clearSelection();
  }

  // ---- 文件拖拽上传 ----
  const isFileDrag = (e) =>
    Array.from(e.dataTransfer?.types || []).includes("Files");
  function onFileDragEnter(e) {
    e.preventDefault();
    if (isFileDrag(e)) setDragActive(true);
  }
  function onFileDragOver(e) {
    e.preventDefault();
    if (isFileDrag(e)) {
      e.dataTransfer.dropEffect = "copy";
      if (!dragActive) setDragActive(true);
    }
  }
  function onFileDragLeave(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setDragActive(false);
  }
  function onFileDrop(e) {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) doUpload(files);
  }

  // ---- 划词菜单 ----
  function onTextMouseUp(e) {
    const el = textareaRef.current;
    if (!el) return;
    const text = draft.content.slice(el.selectionStart, el.selectionEnd).trim();
    if (text) setPopover({ text, x: e.clientX, y: e.clientY });
    else setPopover(null);
  }
  function openQuickAdd(type) {
    setQuickAdd({ type, text: popover.text });
    setPopover(null);
  }
  function onQuickAddDone(type) {
    const label = { character: "人物", world: "世界观设定", relation: "人物关系" }[type];
    setQuickAdd(null);
    setFlash(`✅ 已添加为${label}`);
    setTimeout(() => setFlash(""), 2500);
  }

  const charCount = draft.content.replace(/\s/g, "").length;

  const renderChapter = (ch, groupKey) => (
    <motion.li
      key={ch.id}
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
      className={
        (ch.id === activeId ? "active" : "") +
        (selected.has(ch.id) ? " selected" : "") +
        (ch.id === dragOverChapter ? " dragover" : "")
      }
      draggable
      onDragStart={(e) => {
        beginDrag(ch.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (!dragIds.current.length) return;
        e.preventDefault();
        e.stopPropagation();
        setDragOverChapter(ch.id);
        setDragOverKey(groupKey);
      }}
      onDrop={(e) => onChapterDrop(e, groupKey, ch.id)}
      onClick={() => selectChapter(ch)}
    >
      <div className="row" style={{ justifyContent: "space-between" }}>
        <label className="ch-check" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected.has(ch.id)}
            onChange={(e) => toggleSelect(ch.id, e)}
          />
        </label>
        <span style={{ flex: 1 }}>
          {ch.order}. {ch.title || "未命名"}
        </span>
        <button className="del" onClick={(e) => handleDelete(ch.id, e)}>
          ✕
        </button>
      </div>
      <div className="meta">{ch.word_count} 字</div>
    </motion.li>
  );

  return (
    <div className="chapter-layout">
      {/* 左：卷 / 章节列表（整列作为拖拽上传区）*/}
      <div
        className={"chapter-col dropzone" + (dragActive ? " drag-active" : "")}
        data-dropzone
        onDragEnter={onFileDragEnter}
        onDragOver={onFileDragOver}
        onDragLeave={onFileDragLeave}
        onDrop={onFileDrop}
      >
        {dragActive && <div className="drop-overlay">松开鼠标即可上传文档</div>}
        <div className="toolbar">
          <div className="new-menu-wrap">
            <button className="primary" onClick={() => setNewMenu((v) => !v)}>
              + 新建 ▾
            </button>
            {newMenu && (
              <div className="new-menu" onMouseLeave={() => setNewMenu(false)}>
                <button
                  onClick={() => {
                    setNewMenu(false);
                    setVolTitle("");
                    setShowNewVol(true);
                  }}
                >
                  📚 新建卷
                </button>
                <button
                  onClick={() => {
                    setNewMenu(false);
                    const cur = chapters.find((c) => c.id === activeId);
                    handleNewChapter(cur ? cur.volume_id ?? null : null);
                  }}
                >
                  📄 新建章节
                </button>
              </div>
            )}
          </div>
          <button onClick={() => fileInput.current?.click()} disabled={uploading}>
            {uploading ? "上传中…" : "上传章节"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.md,.markdown,.docx,.pdf"
            multiple
            hidden
            onChange={(e) => doUpload(Array.from(e.target.files || []))}
          />
        </div>
        <div className="hint">支持 .txt / .md / .docx / .pdf；会自动识别「第X卷 / 第X章」</div>

        {selected.size > 0 && (
          <div className="sel-bar">
            <span>已选 {selected.size} 章</span>
            <select
              value=""
              onChange={(e) => e.target.value && moveSelectedTo(e.target.value)}
            >
              <option value="">移动到卷…</option>
              {volumes.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.title}
                </option>
              ))}
              <option value="none">未分卷</option>
            </select>
            <button className="ghost" onClick={clearSelection}>
              取消选择
            </button>
            <span className="hint" style={{ width: "100%" }}>
              提示：也可直接把选中的章节拖到某个卷下
            </span>
          </div>
        )}

        <div className="chapter-groups">
          {chapters.length === 0 && (
            <div className="muted" style={{ padding: "8px 6px" }}>
              还没有章节，点「+ 新建」或上传文档
            </div>
          )}

          {groups.map((g) => {
            const isNone = g.key === "none";
            const showHeader = hasVolumes; // 无卷时不显示分组头，保持简洁
            const isCollapsed = collapsed.has(g.key);
            return (
              <div
                key={g.key}
                className={
                  "vol-group" + (dragOverKey === g.key ? " dragover" : "")
                }
                onDragOver={(e) => {
                  if (dragId.current == null) return;
                  e.preventDefault();
                  setDragOverKey(g.key);
                }}
                onDrop={(e) => onChapterDrop(e, g.key, null)}
              >
                {showHeader && (
                  <div className="vol-header">
                    <button
                      className="vol-toggle"
                      onClick={() => toggleCollapse(g.key)}
                    >
                      {isCollapsed ? "▸" : "▾"}
                    </button>
                    {editingVol?.id === g.volume?.id && !isNone ? (
                      <input
                        className="vol-rename"
                        autoFocus
                        value={editingVol.title}
                        onChange={(e) =>
                          setEditingVol({ ...editingVol, title: e.target.value })
                        }
                        onBlur={() => {
                          if (editingVol.title.trim())
                            handleRenameVolume(editingVol.id, editingVol.title.trim());
                          setEditingVol(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.target.blur();
                          if (e.key === "Escape") setEditingVol(null);
                        }}
                      />
                    ) : (
                      <span
                        className="vol-title"
                        onClick={() => toggleCollapse(g.key)}
                      >
                        {isNone ? "未分卷" : g.volume.title}
                        <span className="vol-count">{g.chapters.length}</span>
                      </span>
                    )}
                    {!isNone && (
                      <span className="vol-actions">
                        <button
                          title="在本卷下新建章节"
                          onClick={() => handleNewChapter(g.volume.id)}
                        >
                          ＋
                        </button>
                        <button
                          title="重命名"
                          onClick={() =>
                            setEditingVol({ id: g.volume.id, title: g.volume.title })
                          }
                        >
                          ✎
                        </button>
                        <button
                          title="删除卷"
                          onClick={() => handleDeleteVolume(g.volume.id)}
                        >
                          🗑
                        </button>
                      </span>
                    )}
                  </div>
                )}
                {!isCollapsed && (
                  <ul className="chapter-list">
                    <AnimatePresence initial={false}>
                      {g.chapters.map((ch) => renderChapter(ch, g.key))}
                    </AnimatePresence>
                    {showHeader && g.chapters.length === 0 && (
                      <li className="muted vol-empty">（空，拖动章节到这里）</li>
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 右：正文编辑区 */}
      <div className="editor-pane">
        {activeId === null ? (
          <div className="muted">← 从左侧选择或新建一个章节</div>
        ) : (
          <>
            <div className="editor-header">
              <input
                className="title-input"
                value={draft.title}
                placeholder="章节标题"
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <span className="muted" style={{ whiteSpace: "nowrap" }}>
                {charCount} 字
              </span>
              <button className="primary" onClick={handleSave} disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </button>
            </div>
            {flash && <div className="ok-text">{flash}</div>}
            <div className="editor-hint hint">
              提示：用鼠标选中正文里的文字，可快速添加为人物 / 世界观 / 关系
            </div>
            <textarea
              ref={textareaRef}
              value={draft.content}
              placeholder="在此写作或粘贴正文……"
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              onMouseDown={() => setPopover(null)}
              onMouseUp={onTextMouseUp}
            />
          </>
        )}
      </div>

      {/* 右：全文分析面板 */}
      <ChapterFunctions />

      {popover && (
        <div
          className="sel-popover"
          style={{ left: popover.x, top: popover.y + 12 }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button onClick={() => openQuickAdd("character")}>添加为人物</button>
          <button onClick={() => openQuickAdd("world")}>添加为世界观</button>
          <button onClick={() => openQuickAdd("relation")}>添加为关系</button>
        </div>
      )}

      <AnimatePresence>
        {quickAdd && (
          <QuickAddModal
            key="quickadd"
            projectId={projectId}
            type={quickAdd.type}
            selectionText={quickAdd.text}
            onClose={() => setQuickAdd(null)}
            onDone={onQuickAddDone}
          />
        )}
      </AnimatePresence>

      {/* 新建卷弹窗 */}
      <AnimatePresence>
        {showNewVol && (
          <Modal key="new-vol" title="新建卷" onClose={() => setShowNewVol(false)}>
            <div className="field">
              <label>卷名称</label>
              <input
                autoFocus
                placeholder="例如：第一卷 · 初入江湖"
                value={volTitle}
                onChange={(e) => setVolTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleNewVolume(volTitle);
                    setShowNewVol(false);
                  }
                }}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setShowNewVol(false)}>取消</button>
              <button
                className="primary"
                onClick={() => {
                  handleNewVolume(volTitle);
                  setShowNewVol(false);
                }}
              >
                确定
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
