import { useRef, useState } from "react";
import Modal from "./Modal";
import { createProject, createChapter, uploadChapters } from "../api/client";

// 新建项目：不再强制填写任何文字，先让用户选择「直接开始写作」或「上传已有文档」
export default function NewProjectChooser({ onClose, onCreated }) {
  const [step, setStep] = useState("choose"); // choose | upload
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const fileInput = useRef(null);

  async function startBlank() {
    setBusy(true);
    try {
      const p = await createProject({ title: "未命名小说" });
      // 顺手建一章空白，进入即可写
      await createChapter(p.id, { title: "第一章", content: "" });
      onCreated(p);
    } catch (e) {
      setMsg(e.friendlyMessage || "创建失败");
      setBusy(false);
    }
  }

  function stem(name) {
    return (name || "").replace(/\.[^.]+$/, "").trim() || "未命名小说";
  }

  async function handleFiles(files) {
    if (!files.length) return;
    setBusy(true);
    setMsg("正在上传并解析…");
    try {
      // 用第一个文件名作为小说名（用户之后可随时改）
      const title = stem(files[0].name);
      const p = await createProject({ title });
      await uploadChapters(p.id, files);
      onCreated(p);
    } catch (e) {
      setMsg(e.friendlyMessage || "上传失败");
      setBusy(false);
    }
  }

  const isFileDrag = (e) =>
    Array.from(e.dataTransfer?.types || []).includes("Files");

  return (
    <Modal
      title="新建小说项目"
      subtitle={step === "choose" ? "选择开始方式，不用先填任何信息" : "上传已有文档，自动导入为章节"}
      onClose={onClose}
    >
      {step === "choose" ? (
        <div className="chooser-grid">
          <button className="chooser-card" onClick={startBlank} disabled={busy}>
            <div className="chooser-emoji">✍️</div>
            <div className="chooser-title">直接开始写作</div>
            <div className="chooser-desc">创建空白项目，立即进入写作页</div>
          </button>
          <button
            className="chooser-card"
            onClick={() => setStep("upload")}
            disabled={busy}
          >
            <div className="chooser-emoji">📄</div>
            <div className="chooser-title">上传已有文档</div>
            <div className="chooser-desc">导入 txt / md / docx / pdf</div>
          </button>
        </div>
      ) : (
        <>
          <div
            className={"upload-drop" + (dragActive ? " drag-active" : "")}
            onDragEnter={(e) => {
              e.preventDefault();
              if (isFileDrag(e)) setDragActive(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (isFileDrag(e)) e.dataTransfer.dropEffect = "copy";
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget)) return;
              setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFiles(Array.from(e.dataTransfer?.files || []));
            }}
            onClick={() => fileInput.current?.click()}
          >
            <div className="chooser-emoji">⬆️</div>
            <div>点击选择文件，或把文件拖到这里</div>
            <div className="hint">支持 .txt / .md / .docx / .pdf，可多选；会自动识别「第X卷 / 第X章」</div>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.md,.markdown,.docx,.pdf"
            multiple
            hidden
            onChange={(e) => handleFiles(Array.from(e.target.files || []))}
          />
        </>
      )}

      {msg && <div className="hint">{msg}</div>}

      <div className="modal-actions">
        {step === "upload" && !busy && (
          <button className="left" onClick={() => setStep("choose")}>
            ← 返回
          </button>
        )}
        <button onClick={onClose} disabled={busy}>
          取消
        </button>
      </div>
    </Modal>
  );
}
