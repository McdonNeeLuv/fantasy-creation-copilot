# Fantasy Creation Copilot · 繁思创作助手

小说创作辅助工具 —— 帮助长篇小说作者**检测前后一致性**、**追踪伏笔埋设与回收**。

写到第 80 章时，你还记得第 3 章说过主角的剑是「玄铁重剑」吗？记得第 12 章埋下的那封信到底回收了没有？
这个工具就是用来管这些事的。

---

## ✨ 它能帮你做什么

| 功能 | 说明 |
| --- | --- |
| **全文一致性检测** | 对整部小说的全部章节做前后矛盾检测（人物设定 / 数值 / 技能 / 时间线），长文自动分批调用再合并 |
| **AI 一键提取设定** | 从全书自动识别人物、人物关系、世界观、伏笔并入库（自动去重）；也支持选中正文划词快速添加，或手动录入 |
| **伏笔追踪** | 记录每个伏笔的埋设章节与回收状态（已埋设 / 已回收 / 已弃用） |
| **伏笔 AI 建议** | 针对拖了很久没回收的伏笔，一键让 AI 结合剧情给出回收时机与写法建议 |
| **人物 & 世界观管理** | 结构化维护人物设定、灵活数值（年龄 / 等级 / 技能）、世界观条目；支持**自定义分类**与**拖拽改分类**、**关键字搜索** |
| **人物关系图谱** | 可视化节点 + 连线（基于 react-flow），拖动布局、拖拽建立关系、连线加标签与备注，位置与关系均持久化 |
| **卷 / 章节结构** | 支持「卷」分组（可折叠），章节可拖拽排序、跨卷移动 |
| **批量导入** | 上传 `.txt` / `.md` / `.docx` / `.pdf`，**自动识别「第 X 卷 / 第 X 章」拆分为卷与章**（纯文本兼容 UTF-8 / GBK）|
| **导出成品** | 按需勾选章节，导出为 `.txt` 或 `.docx` |
| **界面内配置 API** | 点「⚙️ 模型 API 设置」即可填写 / 切换模型并测试连接，无需手改 `.env` |
| **模型不锁定** | 接入任意兼容 OpenAI 格式的大模型 API，也支持 Anthropic Claude |
| **界面** | 紫色调、简洁风格，内置深色 / 浅色模式切换 |

---

## 🚀 快速开始（零基础版）

> 下面每一步都可以照抄。全程大约 10 分钟，其中大半时间是等它自动装东西。

### 第 1 步：把项目下载到本地

如果你会用 git：

```bash
git clone https://github.com/<your-name>/fantasy-creation-copilot.git
cd fantasy-creation-copilot
```

如果不会用 git，也可以在 GitHub 页面点绿色的 **Code → Download ZIP**，下载后解压到任意文件夹（**路径里尽量不要有中文和空格**）。

### 第 2 步：装好运行环境

本工具需要 **Python 3.10+** 和 **Node.js 18+**，都是免费的。

#### Windows：双击 `setup.bat` 就行

**右键点击 `setup.bat` → 选择「以管理员身份运行」。**（静默安装系统软件需要管理员权限。）

它会自动：检测你有没有装 Python 和 Node.js → 缺哪个就**从官网**下载哪个 → 静默安装 → 刷新环境变量 → 直接启动应用。

- 根据网速，下载安装可能需要**几分钟**，中途窗口没反应是正常的。
- Python 安装包会自动勾选「添加到 PATH」，**不需要你手动点选**。
- 装完环境会自动接着跑 `start.bat`，一步到位。

> ✅ **`setup.bat` 只需要跑这一次。** 环境装好之后，以后日常使用**只要双击 `start.bat`** 就行，不用再管 `setup.bat`，也不再需要管理员权限。
>
> 如果你的电脑上 Python 和 Node.js 都已经装好了，`setup.bat` 会直接跳过安装、也不会要求管理员权限，直接启动应用。

<details>
<summary>安全说明：这个脚本会从哪里下载东西？</summary>

只从**官方地址**下载，不经过任何第三方镜像或转发服务：

- Python：`https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe`
- Node.js：`https://nodejs.org/dist/v22.11.0/node-v22.11.0-x64.msi`

两个地址都写死在 `setup.bat` 里，你可以自己打开文件核对。下载下来的安装包带官方 Authenticode 数字签名（Python 的签名者是 `Python Software Foundation`），可以右键「属性 → 数字签名」自行验证。

</details>

#### macOS / Linux：手动装

`setup.bat` 是 Windows 专用的。macOS / Linux 请自行安装：

1. **Python 3.10+** —— <https://www.python.org/downloads/>（或 `brew install python`）
2. **Node.js 18+** —— <https://nodejs.org/> 下载 **LTS（长期支持版）**（或 `brew install node`）

#### 想手动装 Windows 环境也可以

不想让脚本自动装、或者 `setup.bat` 下载失败时：

1. **Python 3.10+** —— <https://www.python.org/downloads/>
   > ⚠️ 安装时第一个界面底部有个复选框 **「Add python.exe to PATH」，必须勾上**，否则后面会提示找不到 Python。
2. **Node.js 18+** —— <https://nodejs.org/> 下载 **LTS**，一路点「下一步」即可。

装完直接双击 `start.bat`，不需要再跑 `setup.bat`。

**怎么确认装好了？** 打开命令行窗口，逐条输入下面的命令并回车，能显示出版本号就说明成功了：

- Windows：按 `Win + R`，输入 `cmd`，回车
- macOS：按 `Command + 空格`，输入 `终端`，回车

```bash
python --version     # 应显示 Python 3.10.x 或更高（Windows 上若无反应，试试 py --version）
node --version       # 应显示 v18.x 或更高
npm --version        # 应显示一串版本号
```

### 第 3 步：启动应用

> Windows 用户如果上一步用的是 `setup.bat`，它已经自动帮你启动了，可以直接跳到第 4 步。

启动脚本会自动完成一整套流程：
建虚拟环境 → 装后端依赖 → 准备配置文件 → 新窗口启动后端 → 装前端依赖 → 启动前端。

**Windows**：直接**双击 `start.bat`**。

**macOS / Linux**：在终端里进入项目目录，运行：

```bash
./start.sh
```

（若提示没有权限，先执行 `chmod +x start.sh` 再重试。）

**第一次运行会比较慢**（要下载几十个依赖包，视网速 1～5 分钟），耐心等着就好。屏幕上依次出现这些就是正常的：

```
==> Preparing backend
    Creating virtualenv .venv
    Installing backend dependencies
    No .env found, copying from .env.example (fill in your API key later)
==> Starting backend in a new window (http://localhost:8000)
==> Preparing frontend
    Installing frontend dependencies (npm install)
======================================================
  Frontend: http://localhost:5173
  Backend API docs: http://localhost:8000/docs
======================================================
```

看到最后那个方框，就说明**启动成功了**。此时会有**两个黑窗口**：一个跑后端，一个跑前端，**都不要关**。

### 第 4 步：打开浏览器

访问 <http://localhost:5173> ，就能看到界面了。

### 第 5 步：填入你的大模型 API Key

这一步不做的话，AI 相关功能（一致性检测、提取设定、伏笔建议）会报错，但手动录入等功能仍可正常使用。

**最省事的办法：在界面里填。** 点左下角 **「⚙️ 模型 API 设置」**：

1. **接入方式**：选 `openai_compatible`（兼容绝大多数厂商），或 `Anthropic（Claude 原生）`
2. 填入 **接口地址 base_url**、**API Key**、**模型名 model**（见下表）
3. 点 **「测试连接」**，出现「✅ 连接正常，模型回复：…」就说明配好了
4. 点 **「保存」**

常见厂商怎么填：

| 厂商 | 接口地址（Base URL） | 模型名示例 |
| --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Kimi（月之暗面）| `https://api.moonshot.cn/v1` | 见其官方文档 |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | 见其官方文档 |
| OpenRouter | `https://openrouter.ai/api/v1` | 具体的 model 路径 |
| 本地 Ollama | `http://localhost:11434/v1` | `llama3.1` |
| Anthropic Claude | 选 `anthropic` 方式，无需填地址 | `claude-sonnet-4-6` |

> API Key 需要去对应厂商官网注册获取，多数按用量付费。国内用户上手成本最低的通常是 DeepSeek。

**以后再次使用**：还是双击 `start.bat`（或跑 `./start.sh`）。因为依赖已经装好了，这次几秒钟就能起来。

---

## 📖 详细使用教程

界面左侧是**项目列表**，右侧是当前项目的五个标签页。

### 新建你的第一部小说

点左上角 **「+ 新建项目」**，会让你二选一：

- **直接开始写作** —— 建一个空项目，自己从第一章写起
- **上传文档** —— 把已经写好的稿子导进来

上传支持 `.txt`、`.md`、`.docx`、`.pdf`。程序会**自动识别正文里的「第 X 卷」「第 X 章」标题并拆分成卷和章**，不用你手动一章章复制。纯文本文件的 UTF-8 和 GBK 编码都能正确读取。

> 小技巧：也可以直接把文件**拖到左侧项目列表区域**，松手就会创建新项目并导入。

项目标题点一下就能改名。

### ① 章节写作

- 左边是**卷 / 章节树**。卷可以折叠；章节可以**拖拽排序**，也能**跨卷拖动**。
- 中间是正文编辑区。
- **划词快速添加**：在正文里选中一段文字（比如一段人物外貌描写），可以直接把它交给 AI 提取成人物 / 世界观 / 伏笔条目入库。

右侧的 **「全文分析」面板**是 AI 功能的主入口，两个按钮：

| 按钮 | 作用 |
| --- | --- |
| **🔍 检测一致性（全文）** | 通读全书所有章节，找出前后矛盾 |
| **🪄 AI 提取设定（全文）** | 从全书自动提取人物 / 关系 / 世界观 / 伏笔并去重入库 |

提取完成后会显示各类条目的入库数量。检测结果直接列在下方的「检测结果」区，同时也会汇总到「一致性问题」标签页。

> 分析范围是全书所有章节；内容较长时程序会**自动分批**调用模型，不会因超出上下文长度而失败。还没有章节时这两个按钮是禁用状态。

### ② 人物库

维护每个角色的设定。除了姓名、简介，还支持**灵活数值字段**（年龄、等级、修为、技能等，字段名自己定，不受固定表单限制）。

- **自定义分类**：可以按阵营、门派、势力等给人物分组，分类名自己起。
- **拖拽改分类**：把人物卡片拖到另一个分类下即可移动。
- **关键字搜索**：人物一多就用顶部搜索框按名字 / 内容筛。

**人物关系图谱**是这一页的重点：

- 每个人物是一个可拖动的节点，**位置会被保存**，下次打开还是你摆的样子。
- 从一个节点**拖一条线到另一个节点**即可建立关系，可以给连线打标签（如「师徒」「宿敌」）并填写**备注**。
- 关系列表支持**正序 / 倒序切换**（默认最新添加的在最前面），备注随时可编辑。

### ③ 世界观

记录地理、势力、魔法体系、历史事件等设定条目。和人物库一样支持**自定义分类**、**拖拽改分类**和**关键字搜索**。

### ④ 伏笔追踪

每条伏笔记录三种状态：

| 状态 | 含义 |
| --- | --- |
| **已埋设**（planted）| 已经写进正文，但还没回收 |
| **已回收**（resolved）| 后文已经交代清楚 |
| **已弃用**（abandoned）| 想好了不写了，主动放弃 |

可以标注它**埋在第几章**、**在第几章回收**。

对于迟迟没回收的伏笔，点 **「💡 AI 修改建议」**，模型会结合你已有的剧情，给出**什么时候回收、怎么写**的具体建议。

### ⑤ 一致性问题

这里集中展示「🔍 检测一致性（全文）」跑出来的所有问题，按状态分组。AI 会找出的矛盾类型包括：

- 人物设定冲突（第 3 章说他是孤儿，第 40 章冒出个亲妹妹）
- 数值矛盾（等级、年龄、时间线对不上）
- 技能 / 能力设定前后不一

每条问题会标出**出自哪一章**，你可以把它标记为 **已解决** 或 **已忽略**（也能改回待处理）。检测结果是**项目级常驻**的，切换标签页不会丢。

> 检测入口在「章节写作」标签页右侧的「全文分析」面板，不在这一页。

### 导出成品

点右上角 **「导出」**，勾选想要的章节（默认全选），选择 `.txt` 或 `.docx` 格式下载。

> 需要 Word 97-2003 的 `.doc` 格式？先导出 `.docx`，再用 Word / WPS 打开另存为 `.doc` 即可。旧版二进制 `.doc` 无法跨平台可靠生成，所以没有直接提供。

### 其它

- 左下角有**深色 / 浅色模式**切换按钮。
- 所有数据都存在你**本地**的 `backend/novel_studio.db` 里，不会上传到任何地方（除了发给你自己配置的那个大模型 API 的正文片段）。

---

## 🛠 常见问题排查

| 现象 | 处理办法 |
| --- | --- |
| **双击 `start.bat` 窗口一闪就没了** | 别双击，先打开 `cmd`，把 `start.bat` 拖进窗口再回车，这样报错信息不会消失。 |
| **`setup.bat` 提示「Administrator rights are required」** | 需要管理员权限才能静默安装系统软件。关掉窗口，**右键 `setup.bat` → 以管理员身份运行**。 |
| **`setup.bat` 提示「Download failed」** | 你的网络访问不了 python.org / nodejs.org。给系统配好代理后重试，或按脚本提示手动去官网下载安装（装完直接双击 `start.bat`，不用再跑 `setup.bat`）。 |
| **`setup.bat` 装完提示「the new PATH is not visible yet」** | 极少数情况下环境变量刷新不生效。按提示关掉窗口，重新双击 `start.bat` 即可，环境其实已经装好了。 |
| **提示找不到 Python / `python` 不是内部或外部命令** | Python 没装，或安装时没勾「Add python.exe to PATH」。跑一次 `setup.bat`，或重装 Python 并勾上该选项。 |
| **明明装了 Python，`python` 却弹出微软商店** | Windows 自带一个「应用执行别名」占位符。到「设置 → 应用 → 高级应用设置 → 应用执行别名」里把 `python.exe` / `python3.exe` 关掉，或直接跑 `setup.bat`（它会把这种情况正确识别为「未安装」）。 |
| **移动或重命名了项目文件夹之后，启动就报 pip 错误** | 虚拟环境里写死了绝对路径，**不能跟着文件夹搬家**。删掉 `backend/.venv` 整个文件夹，再重新运行启动脚本让它自动重建即可（依赖会重新下载，不影响你的小说数据）。 |
| **端口被占用**（`address already in use` / `Port 5173 is already in use`）| 后端换端口：`uvicorn app.main:app --reload --port 8001`；前端换端口：`npm run dev -- --port 5174`。或先结束占用进程（macOS/Linux：`lsof -i :8000`；Windows：`netstat -ano \| findstr :8000` 找到 PID 再 `taskkill /PID <pid> /F`）。 |
| **pip 安装依赖失败 / 太慢** | 升级 pip：`python -m pip install --upgrade pip`；国内可换源：`pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple`。 |
| **npm install 失败 / 太慢** | 换淘宝镜像：`npm install --registry=https://registry.npmmirror.com`；或删除 `frontend/node_modules` 与 `package-lock.json` 后重装。 |
| **PowerShell 无法激活虚拟环境**（`无法加载脚本，因为在此系统上禁止运行脚本`）| 以当前用户放开策略：`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`，或改用 CMD：`.venv\Scripts\activate.bat`。 |
| **检测 / 提取报错「未配置 API Key」或 502** | 检查是否已填 Key，在界面「⚙️ 模型 API 设置」里点「测试连接」定位问题。502 通常代表 Key 无效、余额不足或接口地址填错。 |
| **前端能打开但一操作就报网络错误** | 后端窗口可能被关掉了。打开 <http://localhost:8000/docs> 验证后端是否还活着。 |
| **上传 `.doc` 文件失败** | 只支持新版 `.docx`。用 Word / WPS 打开后「另存为 .docx」再上传。 |

> 📌 **给二次开发者的提醒**：`start.bat` 必须保持**纯 ASCII 内容**（不含中文）。Windows 的 `cmd.exe` 按当前 OEM 代码页逐字节解析批处理文件，UTF-8 中文会变成乱码并导致命令错乱；而在脚本中途执行 `chcp` 切换代码页又会打乱 cmd 的文件读取偏移量。所以脚本里的提示语一律用英文，且路径全部以 `%~dp0` 为基准，不依赖双击时的默认工作目录。

---

## ⚙️ 配置说明（backend/.env）

界面里配置就够用了。如果你更喜欢改文件，可复制 `backend/.env.example` 为 `backend/.env`（启动脚本会在缺失时自动帮你复制一份），其中每一项都有详细中文注释。

| 字段 | 说明 |
| --- | --- |
| `LLM_PROVIDER` | `openai_compatible` 或 `anthropic` |
| `LLM_BASE_URL` | openai_compatible 方式下的接口地址 |
| `LLM_API_KEY` | 对应厂商的 API Key |
| `LLM_MODEL` | 模型名，如 `deepseek-chat`、`gpt-4o-mini`、`llama3.1` |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | anthropic 方式下使用 |
| `BACKEND_PORT` | 后端端口，默认 `8000` |
| `DATABASE_URL` | 可选。留空则用 `backend/novel_studio.db`（SQLite）|

> 🔒 **安全提示**：`.env` 已被 `.gitignore` 忽略，不会被提交。请勿把真实 API Key 写进任何会提交的文件里。

---

## 🧑‍💻 手动启动（进阶）

不想用一键脚本时：

### 1. 后端

```bash
cd backend

python -m venv .venv
# Windows (PowerShell):
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

python -m pip install -r requirements.txt

# 配置环境变量
# Windows (PowerShell):  Copy-Item .env.example .env
# macOS / Linux:         cp .env.example .env

uvicorn app.main:app --reload --port 8000
```

- API 根路径：<http://localhost:8000/>
- 交互式文档（Swagger）：<http://localhost:8000/docs>
- 健康检查：<http://localhost:8000/api/health>

### 2. 前端

```bash
cd frontend
npm install
npm run dev
```

前端开发服务器：<http://localhost:5173>

---

## 🧱 技术栈

| 层 | 技术 |
| --- | --- |
| 后端 | Python · FastAPI · SQLAlchemy · SQLite（`localhost:8000`）|
| 前端 | React · Vite · axios · react-flow（`localhost:5173`）|
| AI | 统一 LLM 抽象层，不锁定任何一家模型商 |

### 关于大模型接入

本项目把 LLM 调用抽象成统一接口：

- **`openai_compatible`**（推荐，通用）：用 openai 官方 SDK，`base_url` 可配置，
  兼容 OpenAI、DeepSeek、Kimi、通义千问、OpenRouter、本地 Ollama 等**绝大多数厂商**
- **`anthropic`**：用 anthropic 官方 SDK，专门适配 Claude 原生 API

业务代码只依赖抽象基类 `LLMProvider`，新增厂商 = 新增一个子类，互不影响。

---

## 📁 项目结构

```
fantasy-creation-copilot/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI 入口
│   │   ├── config.py          # 读取 .env 配置
│   │   ├── database.py        # SQLAlchemy 引擎 / 会话
│   │   ├── models.py          # 数据模型
│   │   ├── schemas.py         # Pydantic 请求/响应模型
│   │   ├── routers/           # API 路由
│   │   │   ├── projects.py    #   项目 CRUD
│   │   │   ├── volumes.py     #   卷
│   │   │   ├── chapters.py    #   章节：CRUD / 上传拆分 / 拖拽排序
│   │   │   ├── characters.py  #   人物（含图谱节点坐标）
│   │   │   ├── relations.py   #   人物关系
│   │   │   ├── world_settings.py  # 世界观
│   │   │   ├── foreshadows.py #   伏笔（含 AI 回收建议）
│   │   │   ├── analysis.py    #   一致性检测 / 设定提取
│   │   │   ├── export.py      #   导出 txt / docx
│   │   │   └── settings.py    #   界面内 LLM 配置与连通性测试
│   │   └── services/
│   │       ├── chapter_split.py       # 「第 X 卷 / 第 X 章」识别拆分
│   │       ├── file_extract.py        # txt/md/docx/pdf 取文本
│   │       ├── consistency_checker.py # 一致性检测（长文分批）
│   │       ├── extractor.py           # 人物/关系/世界观/伏笔提取
│   │       ├── settings_service.py    # LLM 配置读写
│   │       └── llm/                   # LLM 统一抽象层
│   │           ├── base.py               # LLMProvider 抽象基类
│   │           ├── openai_compatible.py  # OpenAI 兼容实现
│   │           ├── anthropic_provider.py # Claude 实现
│   │           └── factory.py            # 按配置返回对应 Provider
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── frontend/                  # React + Vite
│   └── src/components/        # 章节工作区 / 人物库 / 关系图谱 / 伏笔板 / 问题面板 …
├── setup.bat                  # 首次环境向导（Windows：检测/自动安装 Python+Node，须保持纯 ASCII）
├── start.sh                   # 一键启动脚本（macOS / Linux）
├── start.bat                  # 一键启动脚本（Windows，须保持纯 ASCII）
├── .gitignore
├── README.md
└── LICENSE                    # MIT
```

---

## 📄 许可证

[MIT](./LICENSE)
