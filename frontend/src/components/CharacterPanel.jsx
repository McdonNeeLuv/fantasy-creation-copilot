import { useEffect, useMemo, useRef, useState } from "react";
import {
  listCharacters,
  createCharacter,
  updateCharacter,
  deleteCharacter,
  listRelations,
  createRelation,
  updateRelation,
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
  const [newRel, setNewRel] = useState({ source_name: "", target_name: "", relation: "", description: "" });
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [newCategories, setNewCategories] = useState([]); // 用户新建但暂无成员的分类
  const [showNewCat, setShowNewCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [showAddRel, setShowAddRel] = useState(false);
  const [editRel, setEditRel] = useState(null); // 正在编辑的关系
  const [relSortDesc, setRelSortDesc] = useState(true); // 关系排序：默认最新在前
  const [search, setSearch] = useState("");
  const [dropCat, setDropCat] = useState(null); // 拖拽悬停高亮的分组
  const dragId = useRef(null);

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

  // 有序的分类名（来自现有人物 + 用户新建的空分类）
  const categoryNames = useMemo(() => {
    const out = [];
    const seen = new Set();
    for (const c of items) {
      const k = (c.category || "").trim();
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

  // 关系排序：默认最新添加（id 大）在最顶层，可切换正序/倒序
  const sortedRelations = useMemo(() => {
    const arr = [...relations].sort((a, b) => a.id - b.id);
    return relSortDesc ? arr.reverse() : arr;
  }, [relations, relSortDesc]);
  // 关键字搜索：匹配姓名 / 定位 / 分类 / 身份 / 性格 / 外貌
  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) =>
      [c.name, c.role, c.category, c.identity, c.personality, c.appearance]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q))
    );
  }, [items, search]);
  const itemsOf = (cat) =>
    visibleItems.filter((c) => ((c.category || "").trim() || null) === cat);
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

  // 拖拽人物卡片到某个分类分组 → 修改其 category
  async function assignCategory(id, category) {
    const c = items.find((x) => x.id === id);
    if (!c) return;
    if (((c.category || "").trim() || null) === (category || null)) return;
    try {
      await updateCharacter(projectId, id, { category: category || null });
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

  async function addRelation() {
    if (!newRel.source_name.trim() || !newRel.target_name.trim()) {
      onError("关系需要填写两端人物名");
      return;
    }
    try {
      await createRelation(projectId, newRel);
      setNewRel({ source_name: "", target_name: "", relation: "" });
      setShowAddRel(false);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  async function saveEditRel() {
    if (!editRel) return;
    try {
      await updateRelation(projectId, editRel.id, {
        relation: editRel.relation || "",
        description: editRel.description || "",
      });
      setEditRel(null);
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
      className="card draggable-card"
      draggable
      onDragStart={() => {
        dragId.current = c.id;
      }}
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
            <button onClick={() => { setCatName(""); setShowNewCat(true); }}>+ 新建分类</button>
            <input
              style={{ flex: 1, minWidth: 200 }}
              placeholder="🔍 搜索人物（姓名 / 定位 / 分类 / 身份 / 性格）"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {items.length === 0 && categoryNames.length === 0 && (
            <div className="muted">
              还没有人物，点「新建人物」添加，或在「章节写作」里用 🪄 AI 提取
            </div>
          )}

          {search.trim() && visibleItems.length === 0 && items.length > 0 && (
            <div className="muted">没有匹配「{search.trim()}」的人物</div>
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
                    <AnimatePresence initial={false}>{list.map(CharCard)}</AnimatePresence>
                    {list.length === 0 && (
                      <div className="muted cat-empty">（空，拖动人物到这里）</div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* 人物关系 */}
          <div className="section-title">🔗 人物关系（{relations.length}）</div>
          <div className="card no-hover">
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <button
                className="primary"
                onClick={() => {
                  setNewRel({ source_name: "", target_name: "", relation: "", description: "" });
                  setShowAddRel(true);
                }}
              >
                + 添加关系
              </button>
              {relations.length > 1 && (
                <button onClick={() => setRelSortDesc((v) => !v)} title="切换正序/倒序">
                  {relSortDesc ? "↓ 最新在前" : "↑ 最早在前"}
                </button>
              )}
            </div>
            <div className="rel-scroll" style={{ marginTop: 12 }}>
              {sortedRelations.map((r) => (
                <div key={r.id} className="rel-item">
                  <strong>{r.source_name}</strong>
                  <span className="arrow">—{r.relation ? ` ${r.relation} ` : " "}→</span>
                  <strong>{r.target_name}</strong>
                  {r.description && <span className="muted">· {r.description}</span>}
                  <div className="row" style={{ gap: 4, marginLeft: "auto" }}>
                    <button className="mini" onClick={() => setEditRel({ ...r })}>
                      编辑
                    </button>
                    <button className="del" onClick={() => removeRelation(r.id)}>
                      ✕
                    </button>
                  </div>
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

      {/* 新建分类弹窗 */}
      <AnimatePresence>
        {showNewCat && (
          <Modal key="char-newcat" title="新建分类" onClose={() => setShowNewCat(false)}>
            <div className="field">
              <label>分类名称</label>
              <input
                autoFocus
                placeholder="例如：反派阵营 / 青云宗 / 主角团"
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

      {/* 添加关系弹窗 */}
      <AnimatePresence>
        {showAddRel && (
          <Modal key="char-addrel" title="添加人物关系" onClose={() => setShowAddRel(false)}>
            <div className="field">
              <label>人物 A *</label>
              <input
                autoFocus
                placeholder="关系起点人物名"
                value={newRel.source_name}
                onChange={(e) => setNewRel({ ...newRel, source_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>关系类型</label>
              <input
                placeholder="例如：师徒 / 敌对 / 兄妹"
                value={newRel.relation}
                onChange={(e) => setNewRel({ ...newRel, relation: e.target.value })}
              />
            </div>
            <div className="field">
              <label>人物 B *</label>
              <input
                placeholder="关系终点人物名"
                value={newRel.target_name}
                onChange={(e) => setNewRel({ ...newRel, target_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>详细备注说明（选填）</label>
              <textarea
                rows={3}
                placeholder="记录这段关系的来龙去脉、变化、伏笔等细节"
                value={newRel.description}
                onChange={(e) => setNewRel({ ...newRel, description: e.target.value })}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setShowAddRel(false)}>取消</button>
              <button className="primary" onClick={addRelation}>
                确定
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* 编辑关系弹窗 */}
      <AnimatePresence>
        {editRel && (
          <Modal key="char-editrel" title="编辑人物关系" onClose={() => setEditRel(null)}>
            <div className="muted" style={{ marginBottom: 10 }}>
              <strong>{editRel.source_name}</strong> → <strong>{editRel.target_name}</strong>
            </div>
            <div className="field">
              <label>关系类型</label>
              <input
                autoFocus
                placeholder="例如：师徒 / 敌对 / 兄妹"
                value={editRel.relation || ""}
                onChange={(e) => setEditRel({ ...editRel, relation: e.target.value })}
              />
            </div>
            <div className="field">
              <label>详细备注说明</label>
              <textarea
                rows={4}
                placeholder="记录这段关系的来龙去脉、变化、伏笔等细节"
                value={editRel.description || ""}
                onChange={(e) => setEditRel({ ...editRel, description: e.target.value })}
              />
            </div>
            <div className="modal-actions">
              <button onClick={() => setEditRel(null)}>取消</button>
              <button className="primary" onClick={saveEditRel}>
                保存
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
