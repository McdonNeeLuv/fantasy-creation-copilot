import { useChapterWorkspace } from "./ChapterWorkspace";

// 右侧「全文分析」面板：检测一致性 / AI 提取设定 / 检测结果（针对整个项目）
export default function ChapterFunctions() {
  const {
    chapters,
    analyzing,
    extracting,
    extractSummary,
    issues,
    handleAnalyze,
    handleExtract,
  } = useChapterWorkspace();

  const disabled = chapters.length === 0;

  return (
    <div className="func-panel">
      <div className="side-label">全文分析</div>
      <button
        className="primary side-fn-btn"
        onClick={handleAnalyze}
        disabled={disabled || analyzing}
        title={disabled ? "还没有章节" : "对全书所有章节做一致性检测"}
      >
        {analyzing ? "检测中…" : "🔍 检测一致性（全文）"}
      </button>
      <button
        className="side-fn-btn"
        onClick={handleExtract}
        disabled={disabled || extracting}
        title={disabled ? "还没有章节" : "从全书提取人物/关系/世界观/伏笔"}
      >
        {extracting ? "提取中…" : "🪄 AI 提取设定（全文）"}
      </button>
      <div className="hint">分析范围为全书所有章节；内容较长时会自动分批调用。</div>

      {extractSummary && (
        <div className="extract-summary" style={{ marginTop: 10 }}>
          <span className="ok-text">已提取入库（去重）：</span>
          <span className="pill">人物 {extractSummary.characters}</span>
          <span className="pill">关系 {extractSummary.relationships}</span>
          <span className="pill">世界观 {extractSummary.world_settings}</span>
          <span className="pill">伏笔 {extractSummary.foreshadows}</span>
        </div>
      )}

      <div className="func-results">
        <div className="side-label">检测结果</div>
        {analyzing && <div className="spinner">正在调用 AI 分析全文…</div>}
        {issues === null && !analyzing && (
          <div className="muted" style={{ padding: "0 2px" }}>
            点击「检测一致性」查看结果
          </div>
        )}
        {issues !== null && issues.length === 0 && !analyzing && (
          <div className="muted" style={{ padding: "0 2px" }}>
            ✅ 全文未发现前后矛盾
          </div>
        )}
        {issues?.map((it) => (
          <div key={it.id} className={"issue " + it.severity}>
            <div>
              <span className={"badge " + it.severity}>{it.severity}</span>
              <span className="badge type">{it.issue_type}</span>
            </div>
            <div style={{ marginTop: 4 }}>{it.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
