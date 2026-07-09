import { useEffect, useState } from "react";
import Modal from "./Modal";
import { getLlmSettings, saveLlmSettings, testLlmSettings } from "../api/client";

// 常用厂商预设，方便一键填 base_url
const PRESETS = {
  "OpenAI": "https://api.openai.com/v1",
  "DeepSeek": "https://api.deepseek.com/v1",
  "Kimi (月之暗面)": "https://api.moonshot.cn/v1",
  "通义千问": "https://dashscope.aliyuncs.com/compatible-mode/v1",
  "OpenRouter": "https://openrouter.ai/api/v1",
  "本地 Ollama": "http://localhost:11434/v1",
};

export default function SettingsModal({ onClose }) {
  const [form, setForm] = useState({
    llm_provider: "openai_compatible",
    llm_base_url: "https://api.deepseek.com/v1",
    llm_api_key: "",
    llm_model: "deepseek-chat",
    anthropic_api_key: "",
    anthropic_model: "claude-sonnet-4-6",
  });
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState("");
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getLlmSettings()
      .then((s) => {
        setStatus(s);
        setForm((f) => ({
          ...f,
          llm_provider: s.llm_provider || f.llm_provider,
          llm_base_url: s.llm_base_url || f.llm_base_url,
          llm_model: s.llm_model || f.llm_model,
          anthropic_model: s.anthropic_model || f.anthropic_model,
        }));
      })
      .catch((e) => setMsg(e.friendlyMessage || "读取配置失败"));
  }, []);

  const isOpenAI = form.llm_provider === "openai_compatible";

  async function handleSave() {
    setSaving(true);
    setMsg("");
    try {
      // 只提交填了值的字段，避免用空字符串覆盖已存的 Key
      const payload = { llm_provider: form.llm_provider };
      for (const k of [
        "llm_base_url",
        "llm_api_key",
        "llm_model",
        "anthropic_api_key",
        "anthropic_model",
      ]) {
        if (form[k]) payload[k] = form[k];
      }
      const s = await saveLlmSettings(payload);
      setStatus(s);
      setMsg("✅ 已保存");
    } catch (e) {
      setMsg(e.friendlyMessage || "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setMsg("测试中……");
    try {
      const r = await testLlmSettings();
      setMsg(`✅ 连接正常，模型回复：${r.reply}`);
    } catch (e) {
      setMsg("❌ " + (e.friendlyMessage || "测试失败"));
    } finally {
      setTesting(false);
    }
  }

  return (
    <Modal
      title="⚙️ 模型 API 设置"
      subtitle="配置一致性检测 / 设定提取所用的大模型。保存在本地，不会上传。"
      onClose={onClose}
    >
      <div className="field">
        <label>接入方式</label>
        <select
          value={form.llm_provider}
          onChange={(e) => setForm({ ...form, llm_provider: e.target.value })}
        >
          <option value="openai_compatible">
            OpenAI 兼容（OpenAI / DeepSeek / Kimi / 通义 / OpenRouter / Ollama…）
          </option>
          <option value="anthropic">Anthropic（Claude 原生）</option>
        </select>
      </div>

      {isOpenAI ? (
        <>
          <div className="field">
            <label>接口地址 base_url</label>
            <input
              value={form.llm_base_url}
              onChange={(e) => setForm({ ...form, llm_base_url: e.target.value })}
              placeholder="https://api.deepseek.com/v1"
            />
            <div className="extract-summary">
              {Object.entries(PRESETS).map(([name, url]) => (
                <button
                  key={name}
                  className="pill"
                  style={{ border: "none", cursor: "pointer" }}
                  onClick={() => setForm({ ...form, llm_base_url: url })}
                  title={url}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>API Key</label>
            <input
              type="password"
              value={form.llm_api_key}
              onChange={(e) => setForm({ ...form, llm_api_key: e.target.value })}
              placeholder={
                status?.llm_api_key_masked
                  ? `已保存 ${status.llm_api_key_masked}（留空则不改动）`
                  : "sk-..."
              }
            />
          </div>
          <div className="field">
            <label>模型名 model</label>
            <input
              value={form.llm_model}
              onChange={(e) => setForm({ ...form, llm_model: e.target.value })}
              placeholder="deepseek-chat / gpt-4o-mini / llama3.1"
            />
          </div>
        </>
      ) : (
        <>
          <div className="field">
            <label>Anthropic API Key</label>
            <input
              type="password"
              value={form.anthropic_api_key}
              onChange={(e) =>
                setForm({ ...form, anthropic_api_key: e.target.value })
              }
              placeholder={
                status?.anthropic_api_key_masked
                  ? `已保存 ${status.anthropic_api_key_masked}（留空则不改动）`
                  : "sk-ant-..."
              }
            />
          </div>
          <div className="field">
            <label>模型名 model</label>
            <input
              value={form.anthropic_model}
              onChange={(e) =>
                setForm({ ...form, anthropic_model: e.target.value })
              }
              placeholder="claude-sonnet-4-6"
            />
          </div>
        </>
      )}

      {msg && (
        <div className={msg.startsWith("✅") ? "ok-text" : "hint"}>{msg}</div>
      )}

      <div className="modal-actions">
        <button className="left" onClick={handleTest} disabled={testing}>
          {testing ? "测试中…" : "测试连接"}
        </button>
        <button onClick={onClose}>关闭</button>
        <button className="primary" onClick={handleSave} disabled={saving}>
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </Modal>
  );
}
