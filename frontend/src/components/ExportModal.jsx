import { useEffect, useState } from "react";
import Modal from "./Modal";
import { listChapters, downloadExport } from "../api/client";

export default function ExportModal({ projectId, onClose }) {
  const [chapters, setChapters] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [format, setFormat] = useState("txt");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    listChapters(projectId)
      .then((chs) => {
        setChapters(chs);
        setSelected(new Set(chs.map((c) => c.id))); // 默认全选
      })
      .catch((e) => setMsg(e.friendlyMessage || "读取章节失败"));
  }, [projectId]);

  function toggle(id) {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  }
  const allSelected = chapters.length > 0 && selected.size === chapters.length;
  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(chapters.map((c) => c.id)));
  }

  async function handleExport() {
    if (selected.size === 0) {
      setMsg("请至少选择一章");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      // 若全选则不传 chapters（后端默认导出全部，顺序更稳）
      const ids = allSelected ? [] : [...selected];
      await downloadExport(projectId, format, ids);
      onClose();
    } catch (e) {
      setMsg(e.friendlyMessage || "导出失败");
      setBusy(false);
    }
  }

  return (
    <Modal
      title="导出小说"
      subtitle="选择格式与要导出的章节"
      onClose={onClose}
      wide
    >
      <div className="field">
        <label>导出格式</label>
        <select value={format} onChange={(e) => setFormat(e.target.value)}>
          <option value="txt">TXT 纯文本（.txt）</option>
          <option value="docx">Word 文档（.docx，可用 Word 另存为 .doc）</option>
        </select>
      </div>

      <div className="row" style={{ justifyContent: "space-between" }}>
        <label style={{ fontWeight: 500, fontSize: 13 }}>
          选择章节（{selected.size}/{chapters.length}）
        </label>
        <button className="ghost" onClick={toggleAll}>
          {allSelected ? "取消全选" : "全选"}
        </button>
      </div>
      <div
        style={{
          maxHeight: 260,
          overflowY: "auto",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-sm)",
          padding: 8,
          marginTop: 6,
        }}
      >
        {chapters.map((c) => (
          <label
            key={c.id}
            className="row"
            style={{ padding: "5px 4px", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={selected.has(c.id)}
              onChange={() => toggle(c.id)}
              style={{ width: "auto" }}
            />
            <span>
              {c.order}. {c.title || "未命名"}
            </span>
            <span className="muted" style={{ marginLeft: "auto" }}>
              {c.word_count} 字
            </span>
          </label>
        ))}
        {chapters.length === 0 && <div className="muted">还没有章节</div>}
      </div>

      {msg && <div className="hint">{msg}</div>}

      <div className="modal-actions">
        <button onClick={onClose}>取消</button>
        <button className="primary" onClick={handleExport} disabled={busy}>
          {busy ? "导出中…" : "导出下载"}
        </button>
      </div>
    </Modal>
  );
}
