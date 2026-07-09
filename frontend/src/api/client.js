import axios from "axios";

// 后端地址。开发环境固定 localhost:8000；如需改动可在此集中修改。
const api = axios.create({
  baseURL: "http://localhost:8000",
  timeout: 120000, // 一致性检测走大模型，可能较慢，给足超时
});

// 统一错误处理：把后端的 {detail: "..."} 提取成可读的 message
api.interceptors.response.use(
  (response) => response,
  (error) => {
    let message = "请求失败";
    if (error.response) {
      const { data, status } = error.response;
      if (data && typeof data.detail === "string") {
        message = data.detail;
      } else if (data && Array.isArray(data.detail)) {
        // FastAPI 校验错误
        message = data.detail.map((d) => d.msg).join("; ");
      } else {
        message = `请求出错（HTTP ${status}）`;
      }
    } else if (error.request) {
      message = "无法连接后端，请确认后端已在 http://localhost:8000 启动";
    }
    error.friendlyMessage = message;
    return Promise.reject(error);
  }
);

// ---- Projects ----
export const listProjects = () => api.get("/api/projects").then((r) => r.data);
export const createProject = (payload) =>
  api.post("/api/projects", payload).then((r) => r.data);
export const updateProject = (id, payload) =>
  api.put(`/api/projects/${id}`, payload).then((r) => r.data);
export const deleteProject = (id) => api.delete(`/api/projects/${id}`);

// ---- Chapters ----
const chBase = (pid) => `/api/projects/${pid}/chapters`;
export const listChapters = (pid) => api.get(chBase(pid)).then((r) => r.data);
export const createChapter = (pid, payload) =>
  api.post(chBase(pid), payload).then((r) => r.data);
export const updateChapter = (pid, cid, payload) =>
  api.put(`${chBase(pid)}/${cid}`, payload).then((r) => r.data);
export const deleteChapter = (pid, cid) => api.delete(`${chBase(pid)}/${cid}`);
export const reorderChapters = (pid, items) =>
  api.put(`${chBase(pid)}/reorder`, items).then((r) => r.data);
export const uploadChapters = (pid, files, autoSplit = true) => {
  const form = new FormData();
  for (const f of files) form.append("files", f);
  return api
    .post(`${chBase(pid)}/upload`, form, {
      params: { auto_split: autoSplit },
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

// ---- Volumes ----
const volBase = (pid) => `/api/projects/${pid}/volumes`;
export const listVolumes = (pid) => api.get(volBase(pid)).then((r) => r.data);
export const createVolume = (pid, payload) =>
  api.post(volBase(pid), payload).then((r) => r.data);
export const updateVolume = (pid, id, payload) =>
  api.put(`${volBase(pid)}/${id}`, payload).then((r) => r.data);
export const deleteVolume = (pid, id) => api.delete(`${volBase(pid)}/${id}`);

// ---- Characters ----
const chrBase = (pid) => `/api/projects/${pid}/characters`;
export const listCharacters = (pid) => api.get(chrBase(pid)).then((r) => r.data);
export const createCharacter = (pid, payload) =>
  api.post(chrBase(pid), payload).then((r) => r.data);
export const updateCharacter = (pid, id, payload) =>
  api.put(`${chrBase(pid)}/${id}`, payload).then((r) => r.data);
export const deleteCharacter = (pid, id) => api.delete(`${chrBase(pid)}/${id}`);
export const saveCharacterPosition = (pid, id, position_x, position_y) =>
  api
    .put(`${chrBase(pid)}/${id}/position`, { position_x, position_y })
    .then((r) => r.data);

// ---- World settings ----
const wsBase = (pid) => `/api/projects/${pid}/world-settings`;
export const listWorldSettings = (pid) => api.get(wsBase(pid)).then((r) => r.data);
export const createWorldSetting = (pid, payload) =>
  api.post(wsBase(pid), payload).then((r) => r.data);
export const updateWorldSetting = (pid, id, payload) =>
  api.put(`${wsBase(pid)}/${id}`, payload).then((r) => r.data);
export const deleteWorldSetting = (pid, id) => api.delete(`${wsBase(pid)}/${id}`);

// ---- Foreshadows ----
const fsBase = (pid) => `/api/projects/${pid}/foreshadows`;
export const listForeshadows = (pid) => api.get(fsBase(pid)).then((r) => r.data);
export const createForeshadow = (pid, payload) =>
  api.post(fsBase(pid), payload).then((r) => r.data);
export const deleteForeshadow = (pid, id) => api.delete(`${fsBase(pid)}/${id}`);
export const resolveForeshadow = (pid, id, payload) =>
  api.put(`${fsBase(pid)}/${id}/resolve`, payload).then((r) => r.data);
export const suggestForeshadow = (pid, id) =>
  api.post(`${fsBase(pid)}/${id}/suggest`).then((r) => r.data);

// ---- Analysis / Issues ----
export const analyzeChapter = (pid, cid) =>
  api.post(`/api/projects/${pid}/chapters/${cid}/analyze`).then((r) => r.data);
export const suggestForeshadows = (pid, cid) =>
  api
    .post(`/api/projects/${pid}/chapters/${cid}/suggest-foreshadows`)
    .then((r) => r.data);
export const listIssues = (pid, status) =>
  api
    .get(`/api/projects/${pid}/issues`, { params: status ? { status } : {} })
    .then((r) => r.data);
export const updateIssueStatus = (pid, id, status) =>
  api
    .put(`/api/projects/${pid}/issues/${id}/status`, { status })
    .then((r) => r.data);

// ---- Whole-project analysis / extraction ----
export const analyzeProject = (pid) =>
  api.post(`/api/projects/${pid}/analyze`).then((r) => r.data);
export const extractProject = (pid) =>
  api.post(`/api/projects/${pid}/extract-all`).then((r) => r.data);

// ---- Entity extraction (AI 自动识别设定) ----
export const extractFromChapter = (pid, cid) =>
  api.post(`/api/projects/${pid}/chapters/${cid}/extract`).then((r) => r.data);
export const extractFromText = (pid, text) =>
  api.post(`/api/projects/${pid}/extract`, { text }).then((r) => r.data);

// ---- Character relations ----
const relBase = (pid) => `/api/projects/${pid}/relations`;
export const listRelations = (pid) => api.get(relBase(pid)).then((r) => r.data);
export const createRelation = (pid, payload) =>
  api.post(relBase(pid), payload).then((r) => r.data);
export const updateRelation = (pid, id, payload) =>
  api.put(`${relBase(pid)}/${id}`, payload).then((r) => r.data);
export const deleteRelation = (pid, id) => api.delete(`${relBase(pid)}/${id}`);

// ---- LLM settings ----
export const getLlmSettings = () =>
  api.get("/api/settings/llm").then((r) => r.data);
export const saveLlmSettings = (payload) =>
  api.put("/api/settings/llm", payload).then((r) => r.data);
export const testLlmSettings = () =>
  api.post("/api/settings/llm/test").then((r) => r.data);

// ---- Export ----
export const exportProjectUrl = (pid, format, chapterIds) => {
  const params = new URLSearchParams({ format });
  if (chapterIds && chapterIds.length) params.set("chapters", chapterIds.join(","));
  return `${api.defaults.baseURL}/api/projects/${pid}/export?${params.toString()}`;
};
export const downloadExport = async (pid, format, chapterIds) => {
  const params = { format };
  if (chapterIds && chapterIds.length) params.chapters = chapterIds.join(",");
  const res = await api.get(`/api/projects/${pid}/export`, {
    params,
    responseType: "blob",
  });
  // 从响应头解析文件名
  const disp = res.headers["content-disposition"] || "";
  let filename = `novel.${format}`;
  const m = /filename\*=UTF-8''([^;]+)/.exec(disp);
  if (m) filename = decodeURIComponent(m[1]);
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
};

export default api;
