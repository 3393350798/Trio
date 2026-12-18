<h1 align="center"><img src="./docs/images/trio.svg" width="40" alt=""> Trio 三重奏</h1>

<p align="center">
  <strong>让 AI 分头写代码，合不合并你来定。</strong><br>
  小改动直接说，复杂任务拖线分工。
</p>

<p align="center">
  <a href="#下载与安装"><strong>下载</strong></a> ·
  <a href="#快速上手">免费演练</a> ·
  <a href="#接入自己的模型">接入模型</a> ·
  <a href="#技术说明">给 AI 和开发者</a>
</p>

[![点击观看 88 秒演示：白板断网后，Carbon 拆任务，Opus 做离线编辑，Astra 写重连同步，Fable 和 Neon 分开检查](./docs/images/guide.png)](./docs/media/trio-demo.mp4)

<p align="center">
  <a href="./docs/media/trio-demo.mp4?raw=1"><strong>下载视频</strong></a> · 01:28 · 中文配音与字幕 · 6.9 MB<br>
  <sub>源码版实录 · 模型回复为模拟 · 演示代码在本地实测</sub>
</p>

## 下载与安装

| 系统 | 推荐 | 备选 |
| --- | --- | --- |
| Windows x64 | [EXE 安装](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-windows-x64-setup.exe) | [ZIP 便携](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-windows-x64.zip) |
| macOS M 系列 | [DMG](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-macos-arm64.dmg) | [ZIP](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-macos-arm64.zip) |
| Linux x64 | [DEB](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-linux-x64.deb) | [AppImage](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/Trio-v1.4.0-linux-x64.AppImage) |

表中是 [v1.4.0 正式版](https://github.com/ZaneLiu114514/Trio/releases/tag/v1.4.0)，不需要装 Node.js。**视频和配图来自新版源码**，展示的 Carbon 拆单、Neon 契约复核及 GPT-6.3 Astra 已包含在本版中。[查看最新发布](https://github.com/ZaneLiu114514/Trio/releases/latest) · [从源码运行](#从源码运行)

### v1.4.0 更新内容

- 需要分阶段拆解和持续跟进的任务交给 Carbon 指挥；Neon 直接处理轻改，并按原始需求复核接口、边界与验证证据。
- 前后端可以由 GPT-6.3 Astra 和 Claude Opus 在独立 Git 工作树并行实现，再由不同模型独立检查。
- 更新 README，加入 88 秒实机演示、白板演练和适配手机的配图。
- 已保存的工作流仍保留显式模型绑定。切到新版分工时，新建对话并选择智能路由或新版模板。

查看[完整更新记录](./docs/releases/v1.4.0.md)、[工作流手册](./WORKFLOWS.md)和代码入口。安装包不含用于发布演示视频的制作工程。

<details>
<summary><strong>安装、系统安全提示和文件校验</strong></summary>

**下载校验**：Windows 版未做代码签名，macOS 版仅有临时签名，未经 Apple Developer ID 签名和公证，系统可能提示或阻止打开。请核对 [SHA256SUMS.txt](https://github.com/ZaneLiu114514/Trio/releases/download/v1.4.0/SHA256SUMS.txt)：Windows 用 `Get-FileHash -Algorithm SHA256 文件路径`，macOS 用 `shasum -a 256 文件路径`，Linux 用 `sha256sum 文件路径`。GitHub 自动生成的 **Source code** 压缩包只含源码。

**Windows 安装提示**：请选择新文件夹、空文件夹或已有的 Trio 目录。首次安装默认只勾选开始菜单，可另选桌面快捷方式。自动更新沿用原路径，不会重新创建已删除的快捷方式。

Windows 便携版请完整解压到可写的新目录，再运行 `Trio/Trio.exe`。macOS 请将 Trio 拖入「应用程序」，不提供 Intel 版。Debian / Ubuntu 推荐 DEB；Linux AppImage 需要先赋予执行权限。

</details>

> **首次启动先看通知设置。**「设置 → QQ 手机推送」里的「我的手机」默认开启，可能发送任务进度和交付物。不需要时请先关闭并保存。

## 快速上手

**不知道选哪个 AI？先说你要做什么。** 选一个项目，输入需求，先别发送。输入框下方会告诉你谁来做、为什么这样安排、至少要调用几次。想自己安排，点「固定当前流程」。

<p align="center"><img src="./docs/images/route.png" width="680" alt="输入白板需求后，Trio 推荐 Carbon 分派 Astra 和 Opus，发送前即可查看最低调用次数或固定流程"></p>

### 不用密钥试一次

断网时，你挪了张黄色便签，又写了张绿色的。同事在线删了黄色那张。重连时，**黄色不能回来，绿色只能留一张**。让两个 AI 分别检查这两件事。

1. **复制示例。** 按版本打开 [安装版白板示例](https://github.com/ZaneLiu114514/Trio/blob/v1.3.0/docs/examples/whiteboard.trio.json) 或 [源码版白板示例](./docs/examples/whiteboard.trio.json)，复制文件全文。
2. **打开画布。** 新对话 → 输入框下的「智能路由」或「节点工作流」→「导入工作流」。粘贴并点「导入粘贴内容」，再从同一菜单点「设计 / 编辑节点工作流」。只想看分工，到这里就够了。
3. **开始演练。** 安装 [Git](https://git-scm.com/downloads)，选择已有提交、没有未提交改动的测试仓库。确认模型节点都写着「演练」，在画布底部输入这句话，点「按当前画布启动运行」。

```text
给多人白板加上离线编辑和重连同步，前后端分别实现。已删除的便签不能复活，离线新增的便签不能丢，重复提交只写一次。
```

![导入后的白板画布：左边拆分需求，中间同时改两个模块，右边分别检查删除和重复提交，最后手动合并](./docs/images/canvas.png)

到了「待合并」，点开差异看一看就好，**不用合并**。示例会在独立目录写模拟文件，不会生成一款白板，也不会替你跑视频里的三项测试。

<details>
<summary><strong>没有测试仓库？用 PowerShell 建一个</strong></summary>

在你希望存放示例的目录下执行以下命令，然后在 Trio 中选择新建的 `trio-whiteboard` 文件夹。请使用一个尚不存在的文件夹名。

```powershell
New-Item -ItemType Directory -Name trio-whiteboard -ErrorAction Stop | ForEach-Object {
    git -C $_.FullName init
    git -C $_.FullName -c user.name="Trio Demo" -c user.email="demo@example.invalid" commit --allow-empty -m "chore(demo): 初始化白板演练仓库"
}
```

这两项 Git 身份设置只对本次空提交生效，不会更改你的全局配置。

</details>

<details>
<summary><strong>换个任务？从工作流库里挑一套</strong></summary>

打开工作流菜单 →「工作流库」。点「使用」直接切换，或点「复制编辑」，像在 ComfyUI 里一样拖动节点、拉线。点开一个节点就能换模型，或者告诉它只检查某一件事。修改后点「保存工作流」。

<p align="center"><img src="./docs/images/templates.png" width="720" alt="源码版工作流库中的轻改、前后端协作、论文算法复现、嵌入式固件、跨模块重构、回归测试与修复、界面设计与交互"></p>

</details>

<details>
<summary><strong>把这张图发给队友，或者只分享一个节点</strong></summary>

点「一键导出分享」，复制分享码或导出 `.trio.json`。对方在「导入工作流」里粘贴或选文件即可。单个节点也可以导出为 `.trio-node.json`。

<p align="center"><img src="./docs/images/import.png" width="440" alt="粘贴以 TRIO1: 开头的分享码，或选择本地工作流文件"></p>

发出前先检查提示词、路径和命令里有没有私人信息。收到别人的图，先看哪些节点能写文件、能执行什么命令，再决定是否信任。本地模型需要重新绑定。

</details>

---

## 技术说明

**给 AI 和开发者。** 先核对运行版本，再选流程。以下以当前源码为准。[工作流手册](./WORKFLOWS.md) · [接入模型](#接入自己的模型) · [源码构建](#从源码运行) · [常见问题](#常见问题) · [反馈问题](#反馈问题)

| 对比项 | [v1.3.0](https://github.com/ZaneLiu114514/Trio/tree/v1.3.0) 安装版 | 当前源码 |
| --- | --- | --- |
| 前后端分派 | Neon 拆单，Sol 和 Opus 执行 | Carbon 规划和拆单，Astra 和 Opus 执行，Neon 核对接口 |
| 模板与型号 | 旧版模板和型号 | 7 套场景、12 套分级流程；新增「界面设计与交互」，内置 GPT 统一为 `gpt-6.3-astra` |
| 接入与异常处理 | 按该版本的设置页配置 | 支持自动查找 `dsh`、手动测试通道，模型交付失败默认询问，可按项目保存选择 |

### 可复制给编程助手

```text
请先确认我用的是 Trio 安装版还是源码版，读取相同版本的 README.md 和 WORKFLOWS.md。
我的目标：______。允许修改：______。验收条件：______。调用上限：______。
先给出最简单可行的流程，标明谁负责修改、谁独立检查、需要哪些工具、哪些步骤可能产生费用。
不要索取或输出密钥。未经确认不调用付费模型，不运行外来命令，不自动合并或推送。
完成后分别列出实际改动、执行过的验证与结果、未验证项。模拟输出、待合并、人工放行都不是测试通过。
```

### 分工与执行

| 需求 | 默认安排（预算充足时） |
| --- | --- |
| 局部文案、颜色、样式 | Neon 直接修改，人工检查差异 |
| 新增后端接口 | Astra 编写，Carbon 与 Fable 复核 |
| 新增界面与交互 | Opus 编写，Carbon 与 Astra 复核 |
| 跨模块或多轮任务 | 需要拆单时由 Carbon 检查依赖、划分文件范围并跟进；Neon 对照原始需求、接口和测试结果查漏 |
| 前后端协作 | Carbon 分派；Astra 后端、Opus 前端，分别使用独立 Git 工作树；合流后由 Neon 和 Fable 分开检查 |
| 支付、权限等高风险改动 | 保留三方审查和 Fable 终审，缺少验证时暂停交付 |

- **选择流程**：[本地路由](./electron/core/workflowCatalog.ts) 读取任务、文件范围、附件、仓库规模和预算，不额外调用分类模型。界面给的是调用下限，不含工具、重试、返工和追问，不是报价。预算不足时可能减少分工或提示暂停。
- **沿用旧图**：已启动的任务和追问沿用原图。新建的指挥节点默认选 Carbon，不覆盖保存过的指挥模型。内置 Sol、Terra、旧 Astra 由[别名映射](./electron/core/modelAliases.ts)转到新版 Astra，保留连线和手写提示词。自定义部署名请自行核实。要采用新分工，新开对话后选智能路由或重选模板。
- **并行和验收**：结合项目调整 `frontend/`、`backend/` 等可写范围。给终端校验节点配置项目命令，在交付节点开启「缺少验证时暂停交付」。导入的外部命令须明确确认信任；未执行、失败和人工豁免分别记录。核对实际输出和差异后再合并。
- **复现白板示例**：检查 [JSON](./docs/examples/whiteboard.trio.json) 的 8 个节点和 11 条边，模型通道均为 `dry_run_sim`，两名开发者使用独立工作树，未配置终端校验，不自动合并。视频额外用演示脚本重放了删除冲突、离线新增和重复提交，不是线上模型评测。

### 代码入口

| 要改什么 | 先看哪里 | 怎样验证 |
| --- | --- | --- |
| 路由、节点默认值和分享格式 | [workflowCatalog.ts](./electron/core/workflowCatalog.ts) → [workflowGraph.ts](./electron/core/workflowGraph.ts) | `npm run test:platform`，检查轻改、长任务、预算和旧图导入 |
| 画布和对话框 | [App.tsx](./src/App.tsx) → [WorkflowCanvas.tsx](./src/components/WorkflowCanvas.tsx) → [IPC](./electron/ipc.ts) | `npm run build` 后 `npm run test:smoke`，检查拖线、分享和启动 |
| 编排、隔离、复核和交付 | [orchestrator.ts](./electron/core/orchestrator.ts) → [graphEngine.ts](./electron/core/graphEngine.ts) → [gitWorktree.ts](./electron/core/gitWorktree.ts) | `npm test`，核对并行、驳回、返工和验证状态 |
| 模型通道和失败决策 | [驱动](./electron/core/drivers/) · [通道检测](./electron/core/channelProbe.ts) · [交付失败](./electron/core/deliveryFailure.ts) | `npm run test:platform`；实际连通性单独确认 |

## 接入自己的模型

你可以只接入一个模型，也可以让不同节点使用不同服务。截图中的模型名称仅用于演练，实际可用的模型和费用取决于你的配置。

| 方式 | 设置入口 | 准备工作 |
| --- | --- | --- |
| 本地 CLI / SDK | Trio 设置 → 通道与凭据 | 安装并登录所用工具，确认 Trio 可以找到它。 |
| API 直连 | Trio 设置 → 通道与凭据 | 填写对应服务的地址和密钥，在工作流菜单切到「API 直连」。 |
| 本地模型 | Trio 设置 → 系统与自定义模型 → 本地模型 | 先启动 Ollama、LM Studio 或兼容服务，读取列表并添加模型。保存后在画布中将目标节点切到「本地 · 模型名」。 |

**本地模型只影响绑定的节点。** 其他节点、终审、工具、命令和通知仍可能联网。Trio 不下载模型权重；只读复核可用纯文本模型，负责改文件的节点需要支持工具调用。详见 [本地模型配置](./WORKFLOWS.md#给节点绑定本地模型)。

### 模型交付失败怎么办？

任务中模型调用报错、返回空内容或输出被截断时，Trio 默认先询问。失败的调用会等你选择，不会直接重试或切换模型。

- **暂停任务**：先核对已写入的内容、凭据或预算，再决定是否继续。
- **重试原模型**：使用原模型和通道再试一次，计入任务调用预算。
- **自动判断**：卡片会提前说明这次准备怎么处理。可能重试、切换至已配置的备选、转入 SOP 排障或暂停；再次调用可能产生费用。

勾选「设为本项目默认选项」才会记住决定。也可随时点顶部项目名 →「模型交付失败时」修改，选「每次询问」清除默认。偏好仅在本机按项目目录保存，不随工作流分享。重复失败或涉及不可逆步骤时仍会询问；预算耗尽、安全拦截和正常的审查不通过另行处理。

### 测试模型通道

在「设置 → 通道与凭据」中，填写地址与密钥后，不必先保存。展开「通道测试」可单独测试或重测某一项，也可以点「一键测试全部通道」。面板分别显示四组 API 和本地 CLI / SDK 的状态、耗时及失败提示，可随时停止。修改配置会清空旧结果。

- **手动点击才会发送真实测试短句，可能消耗额度。** 同时最多测试 3 项，每项限时 60 秒。缺少对应密钥的 API 会跳过，不会改用其他通道代答。
- 测试按面板所示的代表模型进行。Codex 使用本机 CLI 的登录配置，dsh 使用 Harness 配置的模型。API 通过不代表本地程序可用，也不代表所有自定义节点都可用。
- 只有收到完整的 `TRIO_OK` 回复才算通过。测试不会自动保存配置或切换工作流通道，也不评估编程能力。

### DeepSeek Harness 自动接入

安装 DeepSeek Harness 后，将 DeepSeek 节点设为「本地 CLI / SDK」。Trio 会先查找 PATH 中的 `dsh`，再查找常用安装目录。Windows 默认安装无需手选 `dsh.cmd`，也不需要更改系统 PATH。

「设置 → 通道与凭据」显示实际检测到的版本和路径。路径留空或填 `dsh` 表示自动检测；手动指定的路径优先，路径无效时不会改用其他安装。默认通过 `dsh headless -` 从标准输入发送任务，实际模型由 Harness 配置决定。已有自定义参数模板仍然生效。

**已检测到 dsh，但提示缺少凭据？** 版本检测只验证启动器。请在 Harness 中为 `headless` 模式配置凭据，无需重选路径。也可在 Trio「通道与凭据」填写 DeepSeek API Key 并将节点切换到 API 通道。

### Antigravity 免 Python 接入

从 v1.2.0 起可使用 [Google 官方 CLI](https://antigravity.google/docs/cli/headless/)，不必手动安装 Python SDK。Windows x64 可按下面的步骤在应用内安装；macOS 和 Linux 请先自行安装 `agy`，再在「设置 → 通道与凭据 → Antigravity」检测或填写完整路径。

1. 没有 CLI 时点「安装 CLI」。Trio 从 Google 下载约 300 MB 的 Windows x64 程序，核对 SHA-512 和 Google 数字签名后放入 `%LOCALAPPDATA%\Trio\tools\antigravity`，不修改系统 PATH。
2. 点「登录」并在浏览器完成授权，保存设置。模型节点使用「本地 CLI / SDK」通道。可用模型、配额和费用由账号决定，检测到 CLI 不代表已经登录。
3. 自动模式只在未找到 CLI 时尝试已有的 `google-antigravity` Python SDK。也可固定使用其中一种。登录、权限或模型报错时不会在 CLI 与 SDK 之间自动重试。

## 常见问题

<details>
<summary><strong>为什么显示「待合并」，测试却是「未执行」？</strong></summary>

「待合并」表示有改动等你检查。只有命令实际运行且返回成功，终端验证才会显示「通过」。空命令或尚未确认信任的导入命令不算通过。合并前请查看差异和测试输出，确认用例覆盖了需求。详见 [看懂验收结果](./WORKFLOWS.md#看懂验收结果)。

</details>

<details>
<summary><strong>如何更新？便携版会变成安装版吗？</strong></summary>

从 v1.1.0 起，Windows x64 客户端默认在启动 15 秒后、之后每 6 小时匿名检查 GitHub 正式版。在「Trio 设置 → 系统与自定义模型 → 应用更新」可关闭自动检查、手动检查或查看发布说明。

Windows 安装版和便携版都通过「下载更新」获取更新程序并校验大小和 SHA-256。保存工作后，点「更新并重启」并确认，Trio 会在任务空闲时退出并原地更新。便携版保持便携模式，不创建快捷方式和卸载项。

macOS 和 Linux 从 v1.3.0 开始支持检查更新。下载并校验后，Trio 会定位到安装包；请保存工作、退出应用，再手动安装或替换。

v1.0.0 用户请先从托盘完全退出，再手动安装新版或解压到新文件夹。两种版本共用本机配置和工作树，卸载时保留这些数据。

</details>

<details>
<summary><strong>再次打开 Trio，为什么没有新窗口？</strong></summary>

从 v1.1.1 起，同一用户配置只运行一个实例。再次启动会恢复最小化或隐藏在托盘中的窗口。升级前若已打开多份旧版，请先保存工作并退出多余的实例。

</details>

## 从源码运行

准备 Git、Node.js 24 和 npm。首次启动或打包时需要下载与当前系统和 CPU 架构匹配的 Electron 运行时。

```sh
git clone https://github.com/ZaneLiu114514/Trio.git
cd Trio
npm ci
npm start
```

<details>
<summary><strong>开发、测试与打包命令</strong></summary>

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite 和 Electron 开发环境 |
| `npx tsc --noEmit` | 检查应用和测试的类型 |
| `npm test` | 运行更新器和编排器测试，包含模拟模型与本机回环测试 |
| `npm run test:updater` | 检查版本筛选、偏好、下载校验和安装保护 |
| `npm run test:antigravity` | 检查 CLI 选择、权限、流式协议及下载校验，不调用云端模型 |
| `npm run test:instance` | 隔离验证窗口隐藏、最小化和多进程启动时的单实例行为 |
| `npm run test:platform` | 验证系统终端选择、中文目录和命令失败时停止执行 |
| `npm run test:smoke` | 构建后在隔离配置中启动应用，验证节点编辑、分享和工作流演练 |
| `npm run build` | 构建前端、Electron 主进程和预加载脚本 |
| `npm run build:exe` | 生成 `release/Trio/Trio.exe` 及其运行文件，分发时保留整个 `Trio` 文件夹 |
| `npm run build:release` | 在目标系统上生成对应安装包及该系统的 `latest.json` 和 `SHA256SUMS.txt` |

Windows 打包需要 NSIS 3 Unicode。将 `makensis.exe` 加入 PATH 或把环境变量 `MAKENSIS` 设为其完整路径。图标由 `resources/trio.svg` 自动生成。macOS 和 Linux 通过 electron-builder 在各自系统打包。

项目结构：[界面](./src/) · [工作流引擎与模型驱动](./electron/core/) · [自动化测试](./tests/) · [构建脚本](./scripts/) · [桥接资源](./resources/)

</details>

## 开源许可

Trio 采用 [GNU AGPL 第 3 版](./LICENSE)（`AGPL-3.0-only`），**允许商业使用**。分发程序时须遵守相应的源码提供义务。若修改后的版本支持远程网络交互，须向所有通过网络与它交互的用户显著提供免费获取对应源码的途径。第三方组件按各自许可使用。

## 反馈问题

欢迎在 [GitHub Issues](https://github.com/ZaneLiu114514/Trio/issues) 分享工作流或报告问题。请附上 Trio 版本、操作系统、CPU 架构、使用的执行通道和复现步骤。提交前请移除密钥、私人对话、仓库路径和私有代码。

## 跨平台构建

以下是 v1.3.0 的正式构建目标。自行打包时，请在目标系统运行 `npm ci` 和 `npm run build:release`。

| 系统 | 目标架构 | 文件 | 更新方式 |
| --- | --- | --- | --- |
| Windows | x64 | 安装 EXE、便携 ZIP | 下载校验后，确认退出并原地更新 |
| Linux | x64 | AppImage、DEB | 下载校验后定位文件，退出并手动安装或替换 |
| macOS | Apple Silicon | DMG、ZIP | 下载校验后定位 DMG，退出并手动安装 |

- 工作流验收与自定义 CLI 在 Windows 下使用 PowerShell，在 macOS 和 Linux 下使用 `/bin/sh`。导入其他平台的工作流时，先检查命令是否兼容，再决定是否信任。
- Windows x64 可在应用内安装 Antigravity CLI。其他系统请自行安装官方 `agy`，确保可在 PATH 中找到，或在设置中填写绝对路径。Python SDK 仍为可选项。
- 桌面 QQ 自动化只支持 Windows。其他系统可以使用 OneBot、Webhook 和系统通知。

### 发布前检查

[Desktop 工作流](./.github/workflows/desktop.yml) 在三个系统上检查类型、运行测试、打包并启动应用。它不自动创建 Release。非 PR 构建通过后，可下载各平台制品及合并的 `release-metadata`。手动汇总时，将同版本六个文件放入 `release/` 后执行 `npm run release:manifest -- windows-x64 macos-arm64 linux-x64`；缺任一文件即停止。不要把单平台的清单当成完整清单发布。

确认版本与标签、包文件和哈希一致后，将统一的 `latest.json`、`SHA256SUMS.txt` 和各平台包放在同一版本下，并提供与构建一致的完整对应源码及构建说明。Windows x64 的清单保留旧仓库地址以兼容旧客户端；新客户端从当前仓库下载。
