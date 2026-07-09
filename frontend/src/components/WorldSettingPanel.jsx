import { useEffect, useMemo, useState } from "react";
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

  const groups = useMemo(() => {
    const map = new Map();
    for (const s of items) {
      const k = (s.category || "").trim() || "未分类";
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(s);
    }
    return [...map.entries()];
  }, [items]);
  const allCategories = useMemo(
    () => [...new Set(items.map((s) => (s.category || "").trim()).filter(Boolean))],
    [items]
  );
  function toggle(cat) {
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(cat) ? n.delete(cat) : n.add(cat);
      return n;
    });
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
      className="card"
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
      </div>

      {items.length === 0 && <div className="muted">还没有世界观条目</div>}

      {groups.map(([cat, list]) => (
        <div key={cat} className="cat-group">
          <div className="cat-header" onClick={() => toggle(cat)}>
            <span className="vol-toggle">{collapsed.has(cat) ? "▸" : "▾"}</span>
            <span className="cat-title">{cat}</span>
            <span className="vol-count">{list.length}</span>
          </div>
          {!collapsed.has(cat) && (
            <div className="grid">
              <AnimatePresence initial={false}>{list.map(WorldCard)}</AnimatePresence>
            </div>
          )}
        </div>
      ))}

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
    </div>
  );
}
