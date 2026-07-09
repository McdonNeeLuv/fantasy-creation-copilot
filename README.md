# Novel Consistency Studio

小说创作辅助工具 —— 帮助长篇小说作者**检测前后一致性**、**追踪伏笔埋设与回收**。

## ✨ 核心功能

- **全文一致性检测**：对整部小说的全部章节做前后矛盾检测（人物设定 / 数值 / 技能 / 时间线），长文自动分批调用再合并
- **AI 一键提取设定**：从全书自动识别人物、人物关系、世界观、伏笔并入库（自动去重）；也支持选中正文划词快速添加或手动录入
- **伏笔追踪**：记录每个伏笔的埋设章节与回收状态（planted / resolved / abandoned）
- **人物 & 关系 & 世界观管理**：结构化维护人物设定、灵活数值（年龄/等级/技能）、世界观条目
- **人物关系图谱**：可视化节点+连线（基于 react-flow），拖动布局、拖拽建立关系、连线加标签，位置与关系持久化
- **伏笔 AI 修改建议**：针对拖了很久未回收的伏笔，一键让 AI 结合剧情给出回收时机与写法建议
- **卷 / 章节结构**：支持「卷」分组（可折叠），章节可拖拽排序、跨卷移动
- **写作方式灵活**：新建项目一步到位（直接开始写作 / 上传文档）；批量上传 `.txt` / `.md` / `.docx` / `.pdf`，**自动识别「第 X 卷 / 第 X 章」拆分为卷与章**（纯文本兼容 UTF-8 / GBK）
- **导出成品**：按需勾选章节，导出为 `.txt` 或 `.docx`
- **界面内配置 API**：点「⚙️ 模型 API 设置」即可填写/切换模型、测试连通性，无需手改 `.env`
- **界面**：紫色调、简洁风格，内置深色 / 浅色模式切换
- **模型不锁定**：接入任意兼容 OpenAI 格式的大模型 API，也支持 Anthropic Claude

## 🧱 技术栈

| 层 | 技术 |
| --- | --- |
| 后端 | Python · FastAPI · SQLAlchemy · SQLite（`localhost:8000`）|
| 前端 | React · Vite · axios（`localhost:5173`）|
| AI | 统一 LLM 抽象层，不锁定任何一家模型商 |

## 🤖 支持的大模型 API

本项目把 LLM 调用抽象成统一接口，你可以自由选择接入方式（在 `backend/.env` 中配置）：

- **`openai_compatible`**（推荐，通用）：用 openai 官方 SDK，`base_url` 可配置，
  兼容 OpenAI、DeepSeek、Kimi、通义千问、OpenRouter、本地 Ollama 等**绝大多数厂商**
- **`anthropic`**：用 anthropic 官方 SDK，专门适配 Claude 原生 API

业务代码只依赖抽象基类 `LLMProvider`，新增厂商 = 新增一个子类，互不影响。

## 🚀 本地部署

> 前置要求：Python 3.10+、Node.js 18+

### 1. 克隆项目

```bash
git clone https://github.com/<your-name>/novel-consistency-studio.git
cd novel-consistency-studio
```

### 2. 启动后端

```bash
cd backend

# 创建虚拟环境并安装依赖
python -m venv .venv
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt

# 配置环境变量：复制示例并填入你自己的 API Key
# Windows (PowerShell):  Copy-Item .env.example .env
# macOS / Linux:         cp .env.example .env
# 然后编辑 .env，按注释选择接入方式并填写 Key

# 启动服务
uvicorn app.main:app --reload --port 8000
```

后端启动后：

- API 根路径：<http://localhost:8000/>
- 交互式文档（Swagger）：<http://localhost:8000/docs>
- 健康检查：<http://localhost:8000/api/health>

### 3. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端开发服务器：<http://localhost:5173>

## ⚙️ 配置说明（backend/.env）

复制 `backend/.env.example` 为 `backend/.env`，其中每一项都有详细中文注释。关键字段：

| 字段 | 说明 |
| --- | --- |
| `LLM_PROVIDER` | `openai_compatible` 或 `anthropic` |
| `LLM_BASE_URL` | openai_compatible 方式下的接口地址（各厂商见 `.env.example` 注释）|
| `LLM_API_KEY` | 对应厂商的 API Key |
| `LLM_MODEL` | 模型名，如 `deepseek-chat`、`gpt-4o-mini`、`llama3.1` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | anthropic 方式下使用 |

> 🔒 **安全提示**：`.env` 已被 `.gitignore` 忽略，不会被提交。请勿把真实 API Key 写进任何会提交的文件里。

## 📁 项目结构

```
novel-consistency-studio/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI 入口
│   │   ├── config.py          # 读取 .env 配置
│   │   ├── database.py        # SQLAlchemy 引擎 / 会话
│   │   ├── models.py          # 数据模型
│   │   ├── schemas.py         # Pydantic 请求/响应模型
│   │   ├── routers/           # API 路由（待实现）
│   │   └── services/
│   │       └── llm/           # LLM 统一抽象层
│   │           ├── base.py               # LLMProvider 抽象基类
│   │           ├── openai_compatible.py  # OpenAI 兼容实现
│   │           ├── anthropic_provider.py # Claude 实现
│   │           └── factory.py            # 按配置返回对应 Provider
│   ├── requirements.txt
│   └── .env.example
├── frontend/                  # React + Vite
├── .gitignore
├── README.md
└── LICENSE                    # MIT
```

## 📄 许可证

[MIT](./LICENSE)
