<h1 align="center">
  <img src="./docs/images/trio.svg" width="42" alt=""> Trio 三重奏
</h1>

<p align="center">
  <strong>你的 AI 研发团队，由你编排。</strong><br>
  Gemini Neon 拆任务，GPT-6.3 Astra 写后端和算法，Claude Opus 做界面。谁来复核、何时返工，都能在画布上安排。
</p>

<p align="center">
  <a href="https://github.com/ZaneLiu114514/Trio/releases/latest"><img src="https://img.shields.io/github/v/release/ZaneLiu114514/Trio?style=flat-square&amp;label=release&amp;color=28a080" alt="最新正式版"></a>
  <a href="#下载与安装"><img src="https://img.shields.io/badge/Windows-x64-3974c5?style=flat-square" alt="Windows x64"></a>
  <a href="#下载与安装"><img src="https://img.shields.io/badge/macOS-Apple%20Silicon-494e59?style=flat-square" alt="macOS Apple Silicon"></a>
  <a href="#下载与安装"><img src="https://img.shields.io/badge/Linux-x64-b46824?style=flat-square" alt="Linux x64"></a>
  <a href="./WORKFLOWS.md"><img src="https://img.shields.io/badge/workflows-19-8966c4?style=flat-square" alt="19 套内置工作流"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--only-8d567a?style=flat-square" alt="AGPL-3.0-only"></a>
  <a href="https://github.com/ZaneLiu114514/Trio/actions/workflows/desktop.yml"><img src="https://github.com/ZaneLiu114514/Trio/actions/workflows/desktop.yml/badge.svg" alt="桌面端构建与测试"></a>
</p>

<p align="center">
  <a href="#下载与安装"><strong>下载客户端</strong></a> ·
  <a href="#快速上手">快速上手</a> ·
  <a href="#接入自己的模型">接入模型</a> ·
  <a href="./WORKFLOWS.md">工作流手册</a>
</p>

<p align="center">
  <img src="./docs/images/canvas.png" width="100%" alt="Trio 工作流画布：前后端并行开发，两位审查员分别检查删除冲突和重复提交，最后由人确认合并">
  <br><sub>旧版实机截图，模型响应为模拟 · <a href="./docs/examples/whiteboard.trio.json">获取白板工作流（当前源码版）</a></sub>
</p>

Trio 是一款桌面端 AI 编程工具。改个按钮颜色，直接在对话里提需求就行。遇到跨模块的任务，你可以像在 ComfyUI 里一样拖节点、连线，让前后端在**独立的 Git 工作树**里并行开发，再交给不同模型复核。每个模型节点也可以单独接入本地模型。

Trio 采用 [GNU AGPL 第 3 版](./LICENSE)（`AGPL-3.0-only`），**允许商业使用**。分发程序时须遵守相应的源码提供义务。若修改后的版本支持远程网络交互，须向所有通过网络与它交互的用户显著提供免费获取对应源码的途径。第三方组件按各自许可使用。

## 下载与安装

[Trio v1.3.0 正式版](https://github.com/ZaneLiu114514/Trio/releases/tag/v1.3.0) 支持 Windows、macOS 和 Linux。桌面版自带运行环境，无需安装 Node.js。要运行下面的示例，请先安装 [Git](https://git-scm.com/downloads)。

| 系统 | 下载 v1.3.0 | 如何启动 |
| --- | --- | --- |
| Windows x64 | [EXE 安装版](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-windows-x64-setup.exe) · [ZIP 便携版](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-windows-x64.zip) | 推荐 EXE。便携版请完整解压到可写的新目录，运行 `Trio/Trio.exe`。 |
| macOS · Apple Silicon | [DMG](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-macos-arm64.dmg) · [ZIP](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-macos-arm64.zip) | 打开 DMG 或解压 ZIP，将 Trio 拖入「应用程序」。不提供 Intel 版。 |
| Linux x64 | [DEB](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-linux-x64.deb) · [AppImage](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/Trio-v1.3.0-linux-x64.AppImage) | Debian / Ubuntu 推荐安装 DEB。AppImage 需先赋予执行权限。 |

**下载校验**：Windows 版未做代码签名，macOS 版仅有临时签名，未经 Apple Developer ID 签名和公证，系统可能提示或阻止打开。请核对 [SHA256SUMS.txt](https://github.com/ZaneLiu114514/Trio/releases/download/v1.3.0/SHA256SUMS.txt)：Windows 用 `Get-FileHash -Algorithm SHA256 文件路径`，macOS 用 `shasum -a 256 文件路径`，Linux 用 `sha256sum 文件路径`。GitHub 自动生成的 **Source code** 压缩包只含源码。

**Windows 安装提示**：请选择新文件夹、空文件夹或已有的 Trio 目录。首次安装默认只勾选开始菜单，可另选桌面快捷方式。自动更新沿用原路径，不会重新创建已删除的快捷方式。

> **首次启动**：在左下角「设置 → QQ 手机推送」检查通知。默认开启的「我的手机」推送可能发送任务进度和交付物，不需要时请先关闭并保存。

## 快速上手

**试一试：断网时你移动了一张黄便签，又新建了一张绿便签。同事在另一端删掉了黄便签。重连后，白板上应该剩下什么？**

用 [白板演练工作流](./docs/examples/whiteboard.trio.json) 体验一次分工与复核。所有模型节点都设为「零配额演练」，无需 API Key。只想看图的话，完成第 2 步即可。

1. **导入示例**：打开上面的 JSON，复制全文。在新对话输入框下方点「智能路由」或「节点工作流」→「导入工作流」，粘贴后点「导入粘贴内容」。也可以直接选择下载好的 `.trio.json` 文件。
2. **看分工**：再次打开工作流菜单，点「设计 / 编辑节点工作流」。图中有 8 个节点、11 条连线。两个开发节点分别处理同步服务和离线队列，两个审查节点分别检查删除冲突和重复提交。
3. **选仓库**：在画布底部点文件夹图标，选择一个已有提交、没有未提交改动的测试 Git 仓库。确认模型节点均显示「演练」。
4. **启动演练**：在画布底部输入这条需求，点击「按当前画布启动运行」。

```text
给多人白板加上离线编辑和重连同步，前后端分别实现。已删除的便签不能复活，离线新增的便签不能丢，重复提交只写一次。
```

**验收目标：只剩一张绿便签。** 即便客户端把新增操作发送了两次，服务端也只应写入一次。

**演练时看什么？** 跟踪节点状态和复核意见，最后在「待合并」查看差异即可。演练会在 Git 工作树里写入模拟文件，不会生成可用的白板。此图没有配置终端测试，也不会自动合并。换成真实模型前，请按项目调整 `frontend/`、`backend/` 写入范围，并补上重连测试。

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

## 工作流怎么选

`main` 分支的内置 GPT 已统一为 `gpt-6.3-astra`。旧工作流中的 Sol、Terra 和旧版 Astra 会自动映射，原连线和自定义提示词保留。以下新分工和「界面设计与交互」模板尚未包含在 v1.3.0 安装包中。详见[工作流手册](./WORKFLOWS.md#选择流程)。

| 你想做什么 | 从哪里开始 |
| --- | --- |
| 改一处样式或修一个小问题 | 用「智能路由」。输入需求后，发送前就能看到推荐流程、选择理由和预计最低调用次数。 |
| 设计新页面和交互 | 选「界面设计与交互」，Opus 负责实现，Carbon 和 Astra 复核。 |
| 新增后端接口 | 默认由 Astra 编码，Carbon 和 Fable 复核。 |
| 让前后端同时开工 | 在「工作流库」中复制编辑「前后端协作」。两个编码节点分别在独立的 Git 工作树里修改代码，合流后再联调。 |
| 让不同模型各查一件事 | 在画布中点节点 →「编辑节点详细参数」，设置模型、审查重点和提示词。意见汇总后，按流程返工或交给人裁决。 |
| 测试没跑就暂停交付 | 在终端校验节点填写项目自己的测试命令，在交付节点打开「缺少验证时暂停交付」。时间线区分通过、失败、未执行和人工豁免。 |
| 把流程发给队友 | 点「一键导出分享」，复制分享码或导出 `.trio.json`。只想分享一个节点，可以单独导出 `.trio-node.json`。 |

<details>
<summary><strong>看实机：输入一句需求，Trio 如何选择流程？</strong></summary>

<p align="center"><img src="./docs/images/route.png" width="720" alt="输入白板需求后，智能路由根据前后端联动推荐双审，并显示预计最低调用次数和固定当前流程按钮"></p>

当前版本用本地规则判断，不会为分类额外调用模型。调用次数是估计下限，不含重试等额外开销。点击「固定当前流程」可转为手动编辑。已启动的任务会沿用原图，需要重新选择时请新建对话。

</details>

<details>
<summary><strong>工作流库：7 套场景模板和 12 套分级流程（截图为旧版）</strong></summary>

<p align="center"><img src="./docs/images/templates.png" width="720" alt="工作流库的场景模板：轻改、前后端协作、论文算法复现、嵌入式固件、跨模块重构、回归测试与修复"></p>

点「使用」直接切换，或点「复制编辑」调整节点和连线。保存后可以在「我的工作流」中找到。分享前请检查提示词、路径和命令有无私有信息。导入后先检查节点权限和模型，再决定是否信任外部命令。

</details>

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
