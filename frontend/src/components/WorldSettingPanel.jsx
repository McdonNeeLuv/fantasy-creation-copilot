import { useEffect, useMemo, useRef, useState } from "react";
import {
  listWorldSettings,
  createWorldSetting,
  updateWorldSetting,
  deleteWorldSetting,
} from "../api/client";
import { AnimatePresence, motion } from "framer-motion";
import { useConfirm } from "./ConfirmProvider";
import Modal from "./Modal";

const EMPTY = { category: "", title: "", content: "" };

export default function WorldSettingPanel({ projectId, onError }) {
  const confirm = useConfirm();
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [newCategories, setNewCategories] = useState([]);
  const [showNewCat, setShowNewCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [search, setSearch] = useState("");
  const [dropCat, setDropCat] = useState(null);
  const dragId = useRef(null);

  async function load() {
    try {
      setItems(await listWorldSettings(projectId));
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const categoryNames = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const s of items) {
      const k = (s.category || "").trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(k);
      }
    }
    for (const k of newCategories) {
      const kk = (k || "").trim();
      if (kk && !seen.has(kk)) {
        seen.add(kk);
        out.push(kk);
      }
    }
    return out;
  }, [items, newCategories]);
  const allCategories = categoryNames;
  // 关键字搜索：匹配标题 / 分类 / 内容
  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((s) =>
      [s.title, s.category, s.content]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q))
    );
  }, [items, search]);
  const itemsOf = (cat) =>
    visibleItems.filter((s) => ((s.category || "").trim() || null) === cat);
  const unclassified = itemsOf(null);

  function toggle(cat) {
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(cat) ? n.delete(cat) : n.add(cat);
      return n;
    });
  }

  function addCategory() {
    const n = catName.trim();
    if (!n) {
      onError("请填写分类名称");
      return;
    }
    if (!categoryNames.includes(n)) setNewCategories((s) => [...s, n]);
    setShowNewCat(false);
    setCatName("");
  }

  async function assignCategory(id, category) {
    const s = items.find((x) => x.id === id);
    if (!s) return;
    if (((s.category || "").trim() || null) === (category || null)) return;
    try {
      await updateWorldSetting(projectId, id, { category: category || null });
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  function onGroupDrop(e, cat) {
    e.preventDefault();
    const id = dragId.current;
    dragId.current = null;
    setDropCat(null);
    if (id != null) assignCategory(id, cat);
  }

  async function save() {
    if (!editing.title.trim()) {
      onError("标题不能为空");
      return;
    }
    const payload = {
      category: (editing.category || "").trim() || null,
      title: editing.title,
      content: editing.content,
    };
    try {
      if (editing.id) await updateWorldSetting(projectId, editing.id, payload);
      else await createWorldSetting(projectId, payload);
      setEditing(null);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function remove(id) {
    if (!(await confirm({ title: "删除世界观条目", message: "确定删除该世界观条目吗？" }))) return;
    try {
      await deleteWorldSetting(projectId, id);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  const WorldCard = (s) => (
    <motion.div
      key={s.id}
      layout
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94 }}
      whileHover={{ scale: 1.06 }}
      transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
      className="card draggable-card"
      draggable
      onDragStart={() => {
        dragId.current = s.id;
      }}
    >
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong>{s.title}</strong>
        {s.category && <span className="badge type">{s.category}</span>}
      </div>
      <div style={{ marginTop: 6, fontSize: 14, whiteSpace: "pre-wrap" }}>{s.content}</div>
      <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}>
        <button onClick={() => setEditing({ ...s })}>编辑</button>
        <button className="danger" onClick={() => remove(s.id)}>
          删除
        </button>
      </div>
    </motion.div>
  );

  return (
    <div>
      <div className="toolbar">
        <button className="primary" onClick={() => setEditing({ ...EMPTY })}>
          + 新建条目
        </button>
        <button onClick={() => { setCatName(""); setShowNewCat(true); }}>+ 新建分类</button>
        <input
          style={{ flex: 1, minWidth: 200 }}
          placeholder="🔍 搜索世界观（标题 / 分类 / 内容）"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {items.length === 0 && categoryNames.length === 0 && (
        <div className="muted">还没有世界观条目</div>
      )}

      {search.trim() && visibleItems.length === 0 && items.length > 0 && (
        <div className="muted">没有匹配「{search.trim()}」的世界观条目</div>
      )}

      {[
        ...categoryNames.map((c) => ({ cat: c, list: itemsOf(c) })),
        ...(items.length || categoryNames.length
          ? [{ cat: null, list: unclassified }]
          : []),
      ]
        .filter(({ list }) => !search.trim() || list.length > 0)
        .map(({ cat, list }) => {
        const key = cat === null ? "__none__" : cat;
        return (
          <div
            key={key}
            className={"cat-group droptarget" + (dropCat === key ? " dragover" : "")}
            onDragOver={(e) => {
              if (dragId.current == null) return;
              e.preventDefault();
              setDropCat(key);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget)) return;
              setDropCat(null);
            }}
            onDrop={(e) => onGroupDrop(e, cat)}
          >
            <div className="cat-header" onClick={() => toggle(key)}>
              <span className="vol-toggle">{collapsed.has(key) ? "▸" : "▾"}</span>
              <span className="cat-title">{cat === null ? "未分类" : cat}</span>
              <span className="vol-count">{list.length}</span>
            </div>
            {(!collapsed.has(key) || search.trim()) && (
              <div className="grid">
                <AnimatePresence initial={false}>{list.map(WorldCard)}</AnimatePresence>
                {list.length === 0 && (
                  <div className="muted cat-empty">（空，拖动条目到这里）</div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* 编辑弹窗 */}
      <AnimatePresence>
        {editing && (
          <Modal
            key="world-edit"
            title={editing.id ? "编辑世界观条目" : "新建世界观条目"}
            onClose={() => setEditing(null)}
          >
            <div className="field">
              <label>标题 *</label>
              <input
                value={editing.title}
                autoFocus
                placeholder="给这条设定起个名字"
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div className="field">
              <label>分类（地理 / 势力 / 体系等，可自定义，选填）</label>
              <input
                list="world-cats"
                placeholder="例如：势力 / 地理 / 修炼体系"
                value={editing.category || ""}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              />
              <datalist id="world-cats">
                {allCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label>设定内容</label>
              <textarea
                rows={5}
                value={editing.content || ""}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setEditing(null)}>取消</button>
              <button className="primary" onClick={save}>
                保存
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* 新建分类弹窗 */}
      <AnimatePresence>
        {showNewCat && (
          <Modal key="world-newcat" title="新建分类" onClose={() => setShowNewCat(false)}>
            <div className="field">
              <label>分类名称</label>
              <input
                autoFocus
                placeholder="例如：修炼体系 / 势力 / 地理"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addCategory();
                }}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setShowNewCat(false)}>取消</button>
              <button className="primary" onClick={addCategory}>
                确定
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
