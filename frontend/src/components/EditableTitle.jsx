import { useEffect, useRef, useState } from "react";
import { updateProject } from "../api/client";

// 顶部可点击编辑的小说名称（默认「未命名小说」）
export default function EditableTitle({ project, onSaved, onError }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(project.title);
  const inputRef = useRef(null);

  useEffect(() => {
    setValue(project.title);
  }, [project.id, project.title]);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  async function commit() {
    setEditing(false);
    const next = value.trim();
    if (!next || next === project.title) {
      setValue(project.title);
      return;
    }
    try {
      const updated = await updateProject(project.id, { title: next });
      onSaved?.(updated);
    } catch (e) {
      setValue(project.title);
      onError?.(e.friendlyMessage || "重命名失败");
    }
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        className="novel-title-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setValue(project.title);
            setEditing(false);
          }
        }}
      />
    );
  }

  return (
    <button
      className="novel-title"
      onClick={() => setEditing(true)}
      title="点击修改小说名称"
    >
      {project.title}
      <span className="novel-title-edit">✎</span>
    </button>
  );
}
