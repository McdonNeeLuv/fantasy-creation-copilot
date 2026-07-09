import { useEffect, useMemo, useState } from "react";
import {
  listCharacters,
  createCharacter,
  updateCharacter,
  deleteCharacter,
  listRelations,
  createRelation,
  deleteRelation,
} from "../api/client";
import { AnimatePresence, motion } from "framer-motion";
import { useConfirm } from "./ConfirmProvider";
import Modal from "./Modal";
import RelationGraph from "./RelationGraph";

const EMPTY = {
  name: "",
  role: "",
  category: "",
  identity: "",
  personality: "",
  appearance: "",
  attributes: {},
};

export default function CharacterPanel({ projectId, onError }) {
  const confirm = useConfirm();
  const [view, setView] = useState("list"); // list | graph
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(null);
  const [attrKey, setAttrKey] = useState("");
  const [attrVal, setAttrVal] = useState("");
  const [relations, setRelations] = useState([]);
  const [newRel, setNewRel] = useState({ source_name: "", target_name: "", relation: "" });
  const [collapsed, setCollapsed] = useState(() => new Set());

  async function load() {
    try {
      const [chars, rels] = await Promise.all([
        listCharacters(projectId),
        listRelations(projectId),
      ]);
      setItems(chars);
      setRelations(rels);
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // 按分类分组（未填分类归入「未分类」）
  const groups = useMemo(() => {
    const map = new Map();
    for (const c of items) {
      const k = (c.category || "").trim() || "未分类";
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(c);
    }
    return [...map.entries()];
  }, [items]);
  const allCategories = useMemo(
    () => [...new Set(items.map((c) => (c.category || "").trim()).filter(Boolean))],
    [items]
  );
  function toggle(cat) {
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(cat) ? n.delete(cat) : n.add(cat);
      return n;
    });
  }

  async function addRelation() {
    if (!newRel.source_name.trim() || !newRel.target_name.trim()) {
      onError("关系需要填写两端人物名");
      return;
    }
    try {
      await createRelation(projectId, newRel);
      setNewRel({ source_name: "", target_name: "", relation: "" });
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  async function removeRelation(id) {
    if (!(await confirm({ title: "删除关系", message: "确定删除这条人物关系吗？" }))) return;
    try {
      await deleteRelation(projectId, id);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  const startNew = () => setEditing({ ...EMPTY, attributes: {} });
  const startEdit = (c) => setEditing({ ...c, attributes: { ...(c.attributes || {}) } });

  function addAttr() {
    if (!attrKey.trim()) return;
    setEditing({ ...editing, attributes: { ...editing.attributes, [attrKey.trim()]: attrVal } });
    setAttrKey("");
    setAttrVal("");
  }
  function removeAttr(k) {
    const next = { ...editing.attributes };
    delete next[k];
    setEditing({ ...editing, attributes: next });
  }

  async function save() {
    if (!editing.name.trim()) {
      onError("人物姓名不能为空");
      return;
    }
    const payload = {
      name: editing.name,
      role: editing.role,
      category: (editing.category || "").trim() || null,
      identity: editing.identity,
      personality: editing.personality,
      appearance: editing.appearance,
      attributes: editing.attributes,
    };
    try {
      if (editing.id) await updateCharacter(projectId, editing.id, payload);
      else await createCharacter(projectId, payload);
      setEditing(null);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  async function remove(id) {
    if (!(await confirm({ title: "删除人物", message: "确定删除该人物吗？此操作不可恢复。" }))) return;
    try {
      await deleteCharacter(projectId, id);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  const CharCard = (c) => (
    <motion.div
      key={c.id}
      layout
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94 }}
      whileHover={{ scale: 1.06 }}
      transition={{ duration: 0.18, ease: [0.4, 0, 0.2, 1] }}
      className="card"
    >
      <div className="row" style={{ justifyContent: "space-between" }}>
        <strong>
          {c.name} {c.role && <span className="badge type">{c.role}</span>}
        </strong>
      </div>
      {c.identity && <div className="muted">身份：{c.identity}</div>}
      {c.personality && <div className="muted">性格：{c.personality}</div>}
      {c.attributes && Object.keys(c.attributes).length > 0 && (
        <table className="attr-table">
          <tbody>
            {Object.entries(c.attributes).map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{String(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="toolbar" style={{ marginTop: 10, marginBottom: 0 }}>
        <button onClick={() => startEdit(c)}>编辑</button>
        <button className="danger" onClick={() => remove(c.id)}>
          删除
        </button>
      </div>
    </motion.div>
  );

  return (
    <div className="char-panel">
      <div className="view-toggle">
        <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
          卡片列表
        </button>
        <button className={view === "graph" ? "active" : ""} onClick={() => setView("graph")}>
          关系图谱
        </button>
      </div>

      {view === "graph" ? (
        <RelationGraph projectId={projectId} onError={onError} />
      ) : (
        <div className="char-list-view">
          <div className="toolbar">
            <button className="primary" onClick={startNew}>
              + 新建人物
            </button>
          </div>

          {items.length === 0 && (
            <div className="muted">
              还没有人物，点「新建人物」添加，或在「章节写作」里用 🪄 AI 提取
            </div>
          )}

          {groups.map(([cat, list]) => (
            <div key={cat} className="cat-group">
              <div className="cat-header" onClick={() => toggle(cat)}>
                <span className="vol-toggle">{collapsed.has(cat) ? "▸" : "▾"}</span>
                <span className="cat-title">{cat}</span>
                <span className="vol-count">{list.length}</span>
              </div>
              {!collapsed.has(cat) && (
                <div className="grid">
                  <AnimatePresence initial={false}>{list.map(CharCard)}</AnimatePresence>
                </div>
              )}
            </div>
          ))}

          {/* 人物关系 */}
          <div className="section-title">🔗 人物关系（{relations.length}）</div>
          <div className="card no-hover">
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <input
                style={{ width: 130 }}
                placeholder="人物 A"
                value={newRel.source_name}
                onChange={(e) => setNewRel({ ...newRel, source_name: e.target.value })}
              />
              <input
                style={{ width: 110 }}
                placeholder="关系（师徒…）"
                value={newRel.relation}
                onChange={(e) => setNewRel({ ...newRel, relation: e.target.value })}
              />
              <input
                style={{ width: 130 }}
                placeholder="人物 B"
                value={newRel.target_name}
                onChange={(e) => setNewRel({ ...newRel, target_name: e.target.value })}
              />
              <button className="primary" onClick={addRelation}>
                + 添加关系
              </button>
            </div>
            <div style={{ marginTop: 12 }}>
              {relations.map((r) => (
                <div key={r.id} className="rel-item">
                  <strong>{r.source_name}</strong>
                  <span className="arrow">—{r.relation ? ` ${r.relation} ` : " "}→</span>
                  <strong>{r.target_name}</strong>
                  {r.description && <span className="muted">· {r.description}</span>}
                  <button
                    className="del"
                    style={{ marginLeft: "auto" }}
                    onClick={() => removeRelation(r.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {relations.length === 0 && (
                <div className="muted">
                  还没有人物关系。手动添加，或在「章节写作」里用 🪄 AI 提取自动生成
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 编辑弹窗 */}
      <AnimatePresence>
        {editing && (
          <Modal
            key="char-edit"
            title={editing.id ? "编辑人物" : "新建人物"}
            onClose={() => setEditing(null)}
            wide
          >
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <input
                style={{ flex: 1, minWidth: 140 }}
                placeholder="姓名 *"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
              <input
                style={{ width: 150 }}
                placeholder="定位（主角/反派…）"
                value={editing.role || ""}
                onChange={(e) => setEditing({ ...editing, role: e.target.value })}
              />
            </div>
            <div className="field" style={{ marginTop: 8 }}>
              <label>分类（阵营 / 门派等，可自定义，选填）</label>
              <input
                list="char-cats"
                placeholder="例如：青云宗 / 魔道 / 主角团"
                value={editing.category || ""}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              />
              <datalist id="char-cats">
                {allCategories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <textarea
              style={{ width: "100%", marginTop: 8 }}
              placeholder="身份背景"
              value={editing.identity || ""}
              onChange={(e) => setEditing({ ...editing, identity: e.target.value })}
            />
            <textarea
              style={{ width: "100%", marginTop: 8 }}
              placeholder="性格"
              value={editing.personality || ""}
              onChange={(e) => setEditing({ ...editing, personality: e.target.value })}
            />
            <textarea
              style={{ width: "100%", marginTop: 8 }}
              placeholder="外貌"
              value={editing.appearance || ""}
              onChange={(e) => setEditing({ ...editing, appearance: e.target.value })}
            />

            <h4 style={{ marginBottom: 4 }}>属性（年龄/等级/技能等）</h4>
            <table className="attr-table">
              <tbody>
                {Object.entries(editing.attributes).map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ width: "35%" }}>{k}</td>
                    <td>{String(v)}</td>
                    <td style={{ width: 40 }}>
                      <button className="del" onClick={() => removeAttr(k)}>
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row" style={{ marginTop: 8 }}>
              <input placeholder="属性名，如 等级" value={attrKey} onChange={(e) => setAttrKey(e.target.value)} />
              <input placeholder="值，如 12" value={attrVal} onChange={(e) => setAttrVal(e.target.value)} />
              <button onClick={addAttr}>添加属性</button>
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
