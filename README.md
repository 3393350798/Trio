<h1 align="center"><img src="./docs/images/trio.svg" width="40" alt=""> Trio 三重奏</h1>

<p align="center">
  <strong>让 AI 分头写代码，合不合并你来定。</strong><br>
  说清楚目标，Trio 帮你分工、复核并保留最后的决定权。
</p>

<p align="center">
  <a href="https://github.com/ZaneLiu114514/Trio/releases/latest"><img src="https://img.shields.io/github/v/release/ZaneLiu114514/Trio?style=flat-square&color=777ff5" alt="最新版本"></a>
  <a href="https://github.com/ZaneLiu114514/Trio/stargazers"><img src="https://img.shields.io/github/stars/ZaneLiu114514/Trio?style=flat-square&color=e7bd72" alt="GitHub Stars"></a>
  <a href="https://github.com/ZaneLiu114514/Trio/releases"><img src="https://img.shields.io/github/downloads/ZaneLiu114514/Trio/total?style=flat-square&color=23898d&filter=Trio-*" alt="下载量"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/ZaneLiu114514/Trio?style=flat-square&color=848da5" alt="许可证 AGPL-3.0-only"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-848da5?style=flat-square" alt="支持 Windows、macOS 和 Linux">
  <img src="https://img.shields.io/badge/built%20with-Electron%20%2B%20React-848da5?style=flat-square" alt="使用 Electron 和 React 构建">
  <a href="https://github.com/ZaneLiu114514/Trio/actions/workflows/desktop.yml"><img src="https://img.shields.io/github/actions/workflow/status/ZaneLiu114514/Trio/desktop.yml?branch=main&label=build&style=flat-square" alt="构建状态"></a>
</p>

<p align="center">
  <a href="https://github.com/ZaneLiu114514/Trio/releases/latest"><strong>下载最新版 ↗</strong></a> ·
  <a href="#快速上手">快速上手</a> ·
  <a href="#功能一览">功能一览</a> ·
  <a href="#反馈问题">反馈问题</a> ·
  <a href="./README.en.md">English</a>
</p>

<p align="center">
  <img src="./docs/images/route.png" width="900" alt="输入项目列表的搜索和分页需求后，Trio 在发送前显示推荐分工和预计最低调用次数">
  <br>
  <sub>输入一个真实开发需求，先看 Trio 准备怎么安排，再决定直接开始还是自己改流程。</sub>
</p>

Trio 是一个桌面端 AI 编程工作台。你可以只说一次需求，让多个模型分别处理规划、后端、前端和复核；也可以像搭积木一样拖节点、换模型、保存流程。每次交付都保留差异、验证记录和人工合并入口。

## 下载与安装

| 系统 | 推荐下载 | 便携下载 |
| --- | --- | --- |
| Windows x64 | [EXE 安装程序](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-windows-x64-setup.exe) | [ZIP 便携版](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-windows-x64.zip) |
| macOS Apple Silicon | [DMG](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-macos-arm64.dmg) | [ZIP](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-macos-arm64.zip) |
| Linux x64 | [DEB](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-linux-x64.deb) | [AppImage](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-linux-x64.AppImage) |

当前下载对应 [v1.4.0 正式版](https://github.com/ZaneLiu114514/Trio/releases/tag/v1.4.0)，桌面安装包自带运行环境，不需要另装 Node.js。请先阅读 [SHA256SUMS.txt](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/SHA256SUMS.txt) 和发布页的系统提示；Windows 版未做代码签名，macOS 版未做 Developer ID 签名和公证。

## 功能一览

| 你想做的事 | Trio 怎么帮你 |
| --- | --- |
| 改一个小地方 | 直接交给一个编码节点，查看差异后决定是否采用。 |
| 做一个需要多步跟进的功能 | 先拆出任务和文件范围，再按顺序或并行推进。 |
| 同时改前端和后端 | 两个模型在独立 Git 工作树中分别实现，合流前对照接口。 |
| 不确定结果是否可靠 | 让不同节点独立检查需求、边界、交互和验证证据。 |
| 想自己安排模型 | 打开工作流画布，拖节点、拉线、改提示词，保存成模板。 |
| 想复用或交给队友 | 导出整张工作流或单个节点，生成分享码或 .trio.json。 |

<p align="center"><img src="./docs/images/templates.png" width="760" alt="工作流库包含轻改、前后端协作、论文算法复现、嵌入式固件、跨模块重构、回归测试与修复和界面设计模板"></p>

<p align="center">
  <a href="./docs/media/trio-demo.mp4"><img src="./docs/images/guide.png" width="900" alt="Trio 88 秒桌面端演示视频封面"></a>
  <br>
  <sub><a href="./docs/media/trio-demo.mp4"><strong>观看 88 秒桌面端演示</strong></a> · 中文配音与字幕 · 源码版录制</sub><br>
  <sub>演示中的模型回复是模拟内容；演示代码在本地复放检查，不能当作云端模型能力评测。</sub>
</p>

## 快速上手

默认路径只需要四步：

1. 安装 Trio，选择一个有 Git 提交的项目目录。
2. 新建对话，直接描述你要完成的事情；发送前查看 Trio 推荐的分工、原因和最低调用次数。
3. 直接开始，或点「固定当前流程」自己调整节点和模型。
4. 完成后查看差异与实际验证记录，确认无误再手动合并。

### 主示例：项目列表搜索与分页

把下面这句话直接发给 Trio，能看出前后端协作、边界处理和独立复核分别在哪里发生：

~~~text
给项目列表增加搜索和分页，前后端分别实现。切换关键词时回到第一页，空结果要有清晰提示，并补充接口和界面测试。
~~~

也可以下载 [项目列表协作工作流](./docs/examples/project-list.trio.json)，在新对话的「工作流」菜单里选择「导入工作流」，再按需要绑定自己的模型。这个文件使用 `dry_run_sim` 作为零配额演练通道，不会调用云端模型；把节点切换到已配置的真实通道后，再在测试仓库中运行。

### 不用密钥也能看懂分工

如果只是想看看节点如何协作，可以导入上面的项目列表工作流，确认节点显示「演练」，点「设计 / 编辑节点工作流」查看画布，再到「工作流库」复制编辑。演练不会生成可直接上线的项目，也不会替你运行测试或自动合并。

<details>
<summary><strong>可选：多人白板断网重连演练</strong></summary>

这个例子用于演示冲突复核和重复提交检查，不是 Trio 的主产品案例。复制 [白板工作流](./docs/examples/whiteboard.trio.json) 全文，在「导入工作流」里粘贴，选择一个干净的测试仓库后启动演练。它会在独立目录写模拟文件，黄色便签、绿色便签和重复提交只是演练中的测试数据；不会生成完整白板，也不会自动运行视频里的本地检查。

</details>

### 分享与自定义

打开「工作流 → 设计 / 编辑节点工作流」，可以拖节点、拉线、编辑单节点提示词、绑定本地模型、导入节点或保存到「我的工作流」。点击「一键导出分享」可复制分享码或导出 `.trio.json`。

<p align="center"><img src="./docs/images/import.png" width="520" alt="导入以 TRIO1 开头的工作流分享码或选择本地工作流文件"></p>

分享前请检查提示词、路径和命令中的私人信息。收到外部工作流后，先确认节点能写哪些文件、能执行哪些命令，再决定是否信任；本地模型需要在接收方重新绑定。

---

## 给 AI 和开发者

以下内容按当前源码和 v1.4.0 公开版整理。需要给编程助手读取时，先告诉它你使用的是安装版还是源码版，并同时读取 [WORKFLOWS.md](./WORKFLOWS.md)。

### 当前默认分工

| 需求 | 默认安排（预算充足时） |
| --- | --- |
| 局部文案、颜色、样式 | Neon 直接修改，人工检查差异 |
| 新增后端接口、数据或算法 | Astra 编写，Carbon 与 Fable 复核 |
| 新增界面与交互 | Opus 编写，Carbon 与 Astra 复核 |
| 跨模块或多轮任务 | Carbon 检查依赖、拆单并跟进；Neon 对照原始需求、接口和测试结果查漏 |
| 前后端协作 | Carbon 分派；Astra 后端、Opus 前端，使用独立 Git 工作树；Neon 和 Fable 分开检查 |
| 支付、权限等高风险改动 | 保留三方审查和 Fable 终审，缺少验证时暂停交付 |

- **智能路由**：`electron/core/workflowCatalog.ts` 根据任务描述、文件范围、附件、仓库规模和预算选择本地流程，不额外调用分类模型。界面显示的是最低调用次数，不含工具、重试、返工和追问，不能当作报价。
- **保留旧工作流**：已启动的任务和追问沿用原图；保存过的工作流保留手动绑定。新建指挥节点默认使用 Carbon，旧版内置 Sol、Terra 和 Astra 会映射到 `gpt-6.3-astra`，但不会覆盖自定义部署名和手写提示词。
- **并行与验收**：编码节点可以限制写入目录并使用独立工作树；复核节点独立读取差异和验证记录。未执行、失败和人工放行分别记录，交付前仍需人工检查并决定是否合并。
- **演练边界**：`dry_run_sim` 只用于界面和流程演示，不能证明云端模型的编程能力。真实模型调用、命令执行和硬件验证必须分别确认。

### 给编程助手的任务模板

~~~text
请先确认我用的是 Trio 安装版还是源码版，读取相同版本的 README.md 和 WORKFLOWS.md。
我的目标：______。允许修改：______。验收条件：______。调用上限：______。
先给出最简单可行的流程，标明谁负责修改、谁独立检查、需要哪些工具、哪些步骤可能产生费用。
不要索取或输出密钥。未经确认不调用付费模型，不运行外来命令，不自动合并或推送。
完成后分别列出实际改动、执行过的验证与结果、未验证项。
模拟输出、待合并、人工放行都不是测试通过。
~~~

### 模型与本地服务

| 方式 | 设置入口 | 准备工作 |
| --- | --- | --- |
| 本地 CLI / SDK | 设置 → 通道与凭据 | 安装并登录对应工具，确认 Trio 能找到它。 |
| API 直连 | 设置 → 通道与凭据 | 填写服务地址和密钥，确认部署名与节点绑定一致。 |
| 本地模型 | 设置 → 系统与自定义模型 → 本地模型 | 启动 Ollama、LM Studio 或兼容 `/v1/models` 和 `/v1/chat/completions` 的服务，再绑定目标节点。 |

本地模型只影响绑定它的节点。其他节点、终审、工具、命令和通知仍可能联网；Trio 不下载模型权重。负责写文件的节点需要支持工具调用，纯文本模型可以用于只读复核。完整步骤见 [WORKFLOWS.md 的本地模型章节](./WORKFLOWS.md#给节点绑定本地模型)。

### 模型交付失败

默认先询问，不直接重试、换模型或自动升级排障。用户可以选择暂停任务、重试原模型或自动判断，并在第一次决定时勾选「设为本项目默认选项」。项目偏好保存在本机项目目录，可从项目菜单随时改回「每次询问」。重复失败、预算耗尽和不可逆操作仍可能再次要求人工确认。

### 测试通道

在「设置 → 通道与凭据」中展开「通道测试」，可以单独测试或一键测试全部通道。只有收到完整 `TRIO_OK` 才算测试通过；测试可能消耗额度，不评估模型编程能力，也不会自动保存配置、切换工作流或替你运行项目任务。

### DeepSeek Harness 与 Antigravity

- **DeepSeek Harness**：Trio 会先查找 PATH 中的 `dsh`，再查找常见安装目录。Windows 默认安装无需手选 `dsh.cmd`，默认通过 `dsh headless -` 发送单次任务。检测到启动器不代表 Harness 已配置凭据。
- **Antigravity**：Windows x64 可在应用内安装 Google CLI，核对 SHA-512 和签名后放入 Trio 工具目录，不修改系统 PATH。macOS 和 Linux 需要先自行安装官方 `agy`。Python SDK 是自动模式的备用路径，不是必装依赖。

### 常见问题

<details>
<summary><strong>为什么显示「待合并」，测试却是「未执行」？</strong></summary>

「待合并」表示有改动等你检查。只有命令实际运行且返回成功，终端验证才显示「通过」；空命令、未确认信任的导入命令和模拟输出都不算通过。合并前请查看差异和测试输出。

</details>

<details>
<summary><strong>更新会不会把便携版变成安装版？</strong></summary>

Windows 安装版和便携版都通过设置中的更新入口下载并校验更新；便携版保持便携模式，不创建快捷方式和卸载项。macOS 和 Linux 下载校验后需要你退出应用并手动安装或替换。

</details>

<details>
<summary><strong>为什么再次打开 Trio 没有新窗口？</strong></summary>

Trio 默认只运行一个桌面实例。再次启动时会唤起现有窗口；请从托盘完全退出后再重新打开。

</details>

## 从源码运行

准备 Git、Node.js 24 和 npm。首次启动或打包时需要下载与当前系统和 CPU 架构匹配的 Electron 运行时。

~~~sh
git clone https://github.com/ZaneLiu114514/Trio.git
cd Trio
npm ci
npm start
~~~

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite 和 Electron 开发环境 |
| `npx tsc --noEmit` | 检查应用和测试的类型 |
| `npm test` | 运行更新器和编排器测试，包含模拟模型与本机回环测试 |
| `npm run test:updater` | 检查版本筛选、偏好、下载校验和安装保护 |
| `npm run test:antigravity` | 检查 CLI 选择、权限、流式协议及下载校验，不调用云端模型 |
| `npm run test:instance` | 隔离验证单实例行为 |
| `npm run test:platform` | 验证终端选择、中文目录和命令失败时停止执行 |
| `npm run test:smoke` | 构建后在隔离配置中启动应用，验证节点编辑、分享和工作流演练 |
| `npm run build` | 构建前端、Electron 主进程和预加载脚本 |
| `npm run build:release` | 在目标系统上生成对应安装包 |

项目结构：[界面](./src/) · [工作流引擎与模型驱动](./electron/core/) · [自动化测试](./tests/) · [构建脚本](./scripts/) · [桥接资源](./resources/)

## 开源许可

Trio 采用 [GNU AGPL 第 3 版](./LICENSE)（`AGPL-3.0-only`），允许商业使用。分发程序时须遵守相应的源码提供义务；支持远程网络交互的修改版本还须向交互用户显著提供免费获取对应源码的途径。第三方组件按各自许可使用。

## 反馈问题

欢迎在 [GitHub Issues](https://github.com/ZaneLiu114514/Trio/issues) 分享工作流或报告问题。请附上 Trio 版本、操作系统、CPU 架构、使用的执行通道和复现步骤。提交前请移除密钥、私人对话、仓库路径和私有代码。

## 跨平台构建

| 系统 | 目标架构 | 文件 | 更新方式 |
| --- | --- | --- | --- |
| Windows | x64 | 安装 EXE、便携 ZIP | 下载校验后，确认退出并原地更新 |
| Linux | x64 | AppImage、DEB | 下载校验后定位文件，退出并手动安装或替换 |
| macOS | Apple Silicon | DMG、ZIP | 下载校验后定位 DMG，退出并手动安装 |

- 工作流验收与自定义 CLI 在 Windows 下使用 PowerShell，在 macOS 和 Linux 下使用 `/bin/sh`。导入其他平台的工作流时，先检查命令是否兼容，再决定是否信任。
- Windows x64 可在应用内安装 Antigravity CLI。其他系统请自行安装官方 `agy`，确保可在 PATH 中找到，或在设置中填写绝对路径。
- 桌面 QQ 自动化只支持 Windows。其他系统可以使用 OneBot、Webhook 和系统通知。

发布工作流会在三个系统上检查类型、运行测试、打包并启动应用。它不自动创建 Release；完整发布步骤见 [.github/workflows/desktop.yml](./.github/workflows/desktop.yml) 和 [v1.4.0 发布记录](./docs/releases/v1.4.0.md)。
