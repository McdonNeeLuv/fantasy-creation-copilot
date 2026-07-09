import { useEffect, useState } from "react";
import { listIssues, updateIssueStatus } from "../api/client";

const GROUPS = [
  { key: "open", label: "待处理" },
  { key: "resolved", label: "已解决" },
  { key: "ignored", label: "已忽略" },
];

export default function IssuesPanel({ projectId, onError }) {
  const [items, setItems] = useState([]);

  async function load() {
    try {
      setItems(await listIssues(projectId));
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function setStatus(id, status) {
    try {
      await updateIssueStatus(projectId, id, status);
      await load();
    } catch (e) {
      onError(e.friendlyMessage);
    }
  }

  return (
    <div>
      <div className="muted" style={{ marginBottom: 8 }}>
        共 {items.length} 条一致性问题（在「章节写作」里点检测生成）
      </div>
      {GROUPS.map((g) => {
        const group = items.filter((i) => i.status === g.key);
        return (
          <div key={g.key} className="issue-group">
            <h3>
              {g.label}（{group.length}）
            </h3>
            {group.length === 0 && <div className="muted">无</div>}
            {group.map((it) => (
              <div key={it.id} className={"issue " + it.severity}>
                <div>
                  <span className={"badge " + it.severity}>{it.severity}</span>
                  <span className="badge type">{it.issue_type}</span>
                  {it.chapter_id && (
                    <span className="muted">章节 #{it.chapter_id}</span>
                  )}
                </div>
                <div style={{ margin: "6px 0" }}>{it.description}</div>
                <div className="row">
                  {it.status !== "resolved" && (
                    <button onClick={() => setStatus(it.id, "resolved")}>
                      标记已解决
                    </button>
                  )}
                  {it.status !== "ignored" && (
                    <button onClick={() => setStatus(it.id, "ignored")}>
                      忽略
                    </button>
                  )}
                  {it.status !== "open" && (
                    <button onClick={() => setStatus(it.id, "open")}>
                      重新打开
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
