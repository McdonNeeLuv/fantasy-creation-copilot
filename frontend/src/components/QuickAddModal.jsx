import { useState } from "react";
import Modal from "./Modal";
import {
  createCharacter,
  createWorldSetting,
  createRelation,
} from "../api/client";

const CONFIG = {
  character: { title: "添加为人物", api: createCharacter },
  world: { title: "添加为世界观设定", api: createWorldSetting },
  relation: { title: "添加为人物关系", api: createRelation },
};

export default function QuickAddModal({ projectId, type, selectionText, onClose, onDone }) {
  const cfg = CONFIG[type];
  // 各类型的初始表单，选中文字预填到最合适的字段
  const [form, setForm] = useState(() => {
    if (type === "character")
      return { name: selectionText, role: "", identity: "", personality: "" };
    if (type === "world")
      return { title: "", category: "", content: selectionText };
    return { source_name: selectionText, relation: "", target_name: "" };
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit() {
    // 基本校验
    if (type === "character" && !form.name.trim()) return setMsg("请填写人物姓名");
    if (type === "world" && !form.title.trim()) return setMsg("请填写世界观标题");
    if (type === "relation" && (!form.source_name.trim() || !form.target_name.trim()))
      return setMsg("请填写关系两端的人物名");
    setSaving(true);
    try {
      await cfg.api(projectId, form);
      onDone(type);
    } catch (e) {
      setMsg(e.friendlyMessage || "保存失败");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={cfg.title}
      subtitle="已根据选中文字预填，可继续补充后保存"
      onClose={onClose}
    >
      {type === "character" && (
        <>
          <div className="field">
            <label>姓名 *</label>
            <input value={form.name} autoFocus onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="field">
            <label>定位（选填）</label>
            <input value={form.role} onChange={(e) => set("role", e.target.value)} placeholder="主角 / 配角 / 反派…" />
          </div>
          <div className="field">
            <label>身份背景（选填）</label>
            <textarea rows={2} value={form.identity} onChange={(e) => set("identity", e.target.value)} />
          </div>
          <div className="field">
            <label>性格（选填）</label>
            <textarea rows={2} value={form.personality} onChange={(e) => set("personality", e.target.value)} />
          </div>
        </>
      )}

      {type === "world" && (
        <>
          <div className="field">
            <label>标题 *</label>
            <input value={form.title} autoFocus onChange={(e) => set("title", e.target.value)} placeholder="给这条设定起个名字" />
          </div>
          <div className="field">
            <label>分类（选填）</label>
            <input value={form.category} onChange={(e) => set("category", e.target.value)} placeholder="地理 / 势力 / 体系…" />
          </div>
          <div className="field">
            <label>内容</label>
            <textarea rows={4} value={form.content} onChange={(e) => set("content", e.target.value)} />
          </div>
        </>
      )}

      {type === "relation" && (
        <>
          <div className="field">
            <label>人物 A *</label>
            <input value={form.source_name} autoFocus onChange={(e) => set("source_name", e.target.value)} />
          </div>
          <div className="field">
            <label>关系（选填）</label>
            <input value={form.relation} onChange={(e) => set("relation", e.target.value)} placeholder="师徒 / 父子 / 仇敌…" />
          </div>
          <div className="field">
            <label>人物 B *</label>
            <input value={form.target_name} onChange={(e) => set("target_name", e.target.value)} placeholder="关系另一端的人物名" />
          </div>
        </>
      )}

      {msg && <div className="hint">{msg}</div>}

      <div className="modal-actions">
        <button onClick={onClose}>取消</button>
        <button className="primary" onClick={submit} disabled={saving}>
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </Modal>
  );
}
