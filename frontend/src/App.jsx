import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import "./App.css";
import { listProjects, deleteProject, createProject, uploadChapters } from "./api/client";
import { useConfirm } from "./components/ConfirmProvider";
import { ChapterWorkspaceProvider } from "./components/ChapterWorkspace";
import ChaptersMain from "./components/ChaptersMain";
import CharacterPanel from "./components/CharacterPanel";
import WorldSettingPanel from "./components/WorldSettingPanel";
import ForeshadowBoard from "./components/ForeshadowBoard";
import IssuesPanel from "./components/IssuesPanel";
import SettingsModal from "./components/SettingsModal";
import NewProjectChooser from "./components/NewProjectChooser";
import EditableTitle from "./components/EditableTitle";
import ExportModal from "./components/ExportModal";
import WelcomeIntro from "./components/WelcomeIntro";
import StarEgg from "./components/StarEgg";

const TABS = [
  { key: "chapters", label: "章节写作" },
  { key: "characters", label: "人物库" },
  { key: "world", label: "世界观" },
  { key: "foreshadows", label: "伏笔追踪" },
  { key: "issues", label: "一致性问题" },
];

function getInitialTheme() {
  const saved = localStorage.getItem("ncs-theme");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState("chapters");
  const [error, setError] = useState("");
  const [theme, setTheme] = useState(getInitialTheme);
  // 开场动画：同一会话只展示一次（刷新不重复；关闭标签重开会再看到）
  const [showIntro, setShowIntro] = useState(
    () => !sessionStorage.getItem("ncs-intro-shown")
  );
  function finishIntro() {
    sessionStorage.setItem("ncs-intro-shown", "1");
    setShowIntro(false);
  }
  const [showSettings, setShowSettings] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const confirm = useConfirm();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("ncs-theme", theme);
  }, [theme]);

  async function refreshProjects() {
    try {
      const data = await listProjects();
      setProjects(data);
      // 自愈：若当前选中的项目已不在列表里（例如被删除 / 数据库重置），
      // 自动改选第一个存在的项目，避免一直卡在「项目X不存在」。
      setActiveId((cur) => {
        if (cur !== null && data.some((p) => p.id === cur)) return cur;
        return data.length ? data[0].id : null;
      });
    } catch (e) {
      setError(e.friendlyMessage || "加载项目失败");
    }
  }

  useEffect(() => {
    refreshProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleProjectCreated(p) {
    setShowNewProject(false);
    setError("");
    setTab("chapters");
    await refreshProjects();
    setActiveId(p.id);
  }

  async function handleProjectRenamed() {
    await refreshProjects();
  }

  // 把文件拖到空白首页 / 侧栏空白处 = 快速新建项目并导入
  const [fileDragActive, setFileDragActive] = useState(false);
  const isFileDrag = (e) =>
    Array.from(e.dataTransfer?.types || []).includes("Files");
  function onDropZoneDragOver(e) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    if (!fileDragActive) setFileDragActive(true);
  }
  function onDropZoneDragLeave(e) {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setFileDragActive(false);
  }
  async function onDropZoneDrop(e) {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    setFileDragActive(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (!files.length) return;
    const ok = await confirm({
      title: "导入文档",
      message: `检测到拖入 ${files.length} 个文件，创建新项目并导入为章节？`,
      confirmText: "创建并导入",
      danger: false,
    });
    if (!ok) return;
    try {
      const stem = (files[0].name || "").replace(/\.[^.]+$/, "").trim() || "未命名小说";
      const p = await createProject({ title: stem });
      await uploadChapters(p.id, files);
      setTab("chapters");
      setError("");
      await refreshProjects();
      setActiveId(p.id);
    } catch (err) {
      setError(err.friendlyMessage || "导入失败");
    }
  }

  async function handleDeleteProject(id, e) {
    e.stopPropagation();
    const ok = await confirm({
      title: "删除项目",
      message: "确定删除该项目及其全部章节、人物、设定数据吗？此操作不可恢复。",
    });
    if (!ok) return;
    try {
      await deleteProject(id);
      if (activeId === id) setActiveId(null);
      await refreshProjects();
    } catch (err) {
      setError(err.friendlyMessage || "删除失败");
    }
  }

  const activeProject = projects.find((p) => p.id === activeId) || null;

  return (
    <ChapterWorkspaceProvider projectId={activeProject?.id} onError={setError}>
    <div className="app">
      <aside
        className={"sidebar" + (fileDragActive ? " file-drag" : "")}
        onDragOver={onDropZoneDragOver}
        onDragLeave={onDropZoneDragLeave}
        onDrop={onDropZoneDrop}
      >
        {fileDragActive && (
          <div className="sidebar-drop-hint">松手创建新项目并导入</div>
        )}
        <div className="sidebar-top">
          <div className="brand">
            <StarEgg />
            <div className="brand-text">
              <h1>繁思创作助手</h1>
              <div className="subtitle">Fantasy Creation Copilot</div>
            </div>
          </div>
          <button
            className="primary new-btn"
            onClick={() => setShowNewProject(true)}
          >
            + 新建项目
          </button>
        </div>

        <div className="sidebar-scroll">
          <div className="side-label">我的项目</div>
          <ul className="project-list">
            {projects.map((p) => (
              <li
                key={p.id}
                className={"project-item" + (p.id === activeId ? " active" : "")}
                onClick={() => setActiveId(p.id)}
              >
                <span>{p.title}</span>
                <button
                  className="del"
                  onClick={(e) => handleDeleteProject(p.id, e)}
                >
                  删除
                </button>
              </li>
            ))}
            {projects.length === 0 && (
              <li className="muted" style={{ padding: "8px 10px" }}>
                还没有项目，点上方新建
              </li>
            )}
          </ul>
        </div>

        <div className="sidebar-bottom">
          <button
            className="ghost theme-toggle"
            onClick={() => setShowSettings(true)}
            title="配置模型 API"
          >
            ⚙️ 模型 API 设置
          </button>
          <button
            className="ghost theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            title="切换深色 / 浅色模式"
          >
            {theme === "dark" ? "☀️ 浅色模式" : "🌙 深色模式"}
          </button>
        </div>
      </aside>

      <main className="main">
        {activeProject ? (
          <>
            <div className="main-header">
              <EditableTitle
                project={activeProject}
                onSaved={handleProjectRenamed}
                onError={setError}
              />
              <button className="primary" onClick={() => setShowExport(true)}>
                ⬇ 导出小说
              </button>
            </div>
            <nav className="tabs">
              {TABS.map((t) => (
                <button
                  key={t.key}
                  className={"tab" + (tab === t.key ? " active" : "")}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </nav>
            <div className="content">
              {error && <div className="banner-error">{error}</div>}
              <AnimatePresence mode="wait">
                <motion.div
                  key={tab}
                  className="tab-panel"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16, ease: [0.4, 0, 0.2, 1] }}
                >
                  {tab === "chapters" && <ChaptersMain />}
                  {tab === "characters" && (
                    <CharacterPanel projectId={activeProject.id} onError={setError} />
                  )}
                  {tab === "world" && (
                    <WorldSettingPanel projectId={activeProject.id} onError={setError} />
                  )}
                  {tab === "foreshadows" && (
                    <ForeshadowBoard projectId={activeProject.id} onError={setError} />
                  )}
                  {tab === "issues" && (
                    <IssuesPanel projectId={activeProject.id} onError={setError} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </>
        ) : (
          <div
            className={"content empty-drop" + (fileDragActive ? " file-drag" : "")}
            onDragOver={onDropZoneDragOver}
            onDragLeave={onDropZoneDragLeave}
            onDrop={onDropZoneDrop}
          >
            <div className="empty-state">
              <h2>请选择或新建一个项目</h2>
              <p>点击左上角「+ 新建项目」创建你的第一部小说，或从左侧列表选择已有项目。</p>
              <p className="muted" style={{ marginTop: 16 }}>
                也可以直接把文档（.txt / .md / .docx / .pdf）拖到这里，一键创建项目并导入。
              </p>
            </div>
          </div>
        )}
      </main>

      <AnimatePresence>
        {showSettings && (
          <SettingsModal key="settings" onClose={() => setShowSettings(false)} />
        )}
        {showNewProject && (
          <NewProjectChooser
            key="newproject"
            onClose={() => setShowNewProject(false)}
            onCreated={handleProjectCreated}
          />
        )}
        {showExport && activeProject && (
          <ExportModal
            key="export"
            projectId={activeProject.id}
            onClose={() => setShowExport(false)}
          />
        )}
      </AnimatePresence>
    </div>
    {showIntro && <WelcomeIntro onDone={finishIntro} />}
    </ChapterWorkspaceProvider>
  );
}
