# Trio 三重奏

**你的 AI 研发团队，由你编排。**

Trio 是一款可视化 AI 编程工具。你可以在画布上连接规划、编码、复核和验证节点，为每一步选择云端或本地模型。

[下载 Windows 版](https://github.com/3393350798/Trio/releases/latest) · [工作流快速上手](./WORKFLOWS.md) · [自动化测试](./tests/)

## Windows 快速开始

在 [最新正式版](https://github.com/3393350798/Trio/releases/latest) 的 Assets 中选一个 Windows x64 包。两种方式都自带运行环境，使用 Git 工作树需要另装 Git。

| 包 | 使用方式 |
| --- | --- |
| `Trio-v版本号-windows-x64-setup.exe` | 运行安装向导，安装到当前用户的程序目录。从开始菜单打开「Trio 三重奏」，可在 Windows 设置中卸载。 |
| `Trio-v版本号-windows-x64.zip` | 完整解压到可写的新目录，打开 `Trio/Trio.exe`。保留同目录的 `resources/`、`locales/` 和 DLL。 |

当前程序未做 Windows 代码签名。可以用 PowerShell 的 `Get-FileHash -Algorithm SHA256 文件路径` 与同一版本的 `SHA256SUMS.txt` 比对。GitHub 自动生成的 Source code 压缩包仅含源码。

第一次使用请检查通知渠道。默认开启 QQ 桌面通知并指向「我的手机」，不需要时请关闭。选择一个测试用 Git 仓库，在工作流菜单中选择「零配额演练」，体验任务分配与复核。演练模拟模型输出，仍应检查工作目录、终端命令和外部集成。

真实任务需自行配置对应的 CLI、SDK、API 或本机推理服务。模型名称和可用性取决于你的服务配置。请勿将密钥、聊天记录或私有代码提交到仓库。仅为某个节点选择本地模型，不代表整个工作流离线。

## 更新 Trio

使用 v1.0.0 的用户请先从托盘完全退出，手动下载新版安装程序或将新版 ZIP 解压到新文件夹。两种版本共用原有的本机用户配置和工作树，卸载时保留这些数据。

从 v1.1.1 开始，同一用户配置下只运行一个 Trio。再次打开快捷方式会唤回原窗口，包括最小化和隐藏在托盘中的窗口。升级前如果已打开多份旧版，请先保存工作并退出多余的实例。

从 v1.1.0 开始，Windows x64 客户端默认在启动 15 秒后及每 6 小时匿名检查一次 GitHub 最新正式版。在「Trio 设置 → 系统与自定义模型 → 应用更新」可关闭自动检查、手动检查或查看发布说明。

发现新版时，点击「下载更新」。安装版和便携版都会下载同一个更新程序，校验文件大小和 SHA-256。选择「更新并重启」并确认后，Trio 在任务空闲时退出并原地更新。便携版继续保留便携模式，不创建快捷方式和卸载项。更新前请保存未提交的输入。网络不可用时可稍后重试，也可手动下载。

## 从源码启动

以下命令使用 Windows、Git、Node.js 24 和 npm，首次安装会下载 Electron 运行时。

```sh
git clone https://github.com/3393350798/Trio.git
cd Trio
npm ci
npm start
```

## 工作流示例

> 给订单页新增 CSV 导出，前后端都要改。

Trio 根据需求推荐并行开发流程。你可以在画布上拖线分配前后端任务，把架构复核交给本地模型。两个开发节点分别在独立的 Git 工作树中修改页面和接口。

比如，可以配置一条测试，检查没有订单时导出的 CSV 是否仍包含表头。测试失败时，根据流程设置返工或等待人工判断。未执行的验证不会记为通过。

可以从 18 套内置工作流中挑选模板，编辑节点并导出 `.trio.json` 或分享码。导入他人的模板后，请先检查命令、模型和权限，再决定是否运行。

## 开发与验证

在仓库根目录执行以下命令。

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite 和 Electron 开发环境 |
| `npx tsc --noEmit` | 检查应用和测试的类型 |
| `npm test` | 运行更新器及编排器测试，包含模拟模型与本机回环测试 |
| `npm run test:updater` | 单独测试版本筛选、偏好、下载校验与安装保护 |
| `npm run test:instance` | 使用隔离配置验证窗口隐藏、最小化和同时启动多个进程时的单实例行为 |
| `npm run build` | 构建前端、Electron 主进程和预加载脚本 |
| `npm run build:exe` | 在 Windows 生成 `release/Trio/Trio.exe` 及其运行文件，分发时保留整个 `Trio` 文件夹 |
| `npm run build:release` | 在 Windows x64 生成安装程序、便携 ZIP、`latest.json` 和 `SHA256SUMS.txt` |

打包需要 NSIS 3 Unicode，可将 `makensis.exe` 加入 PATH 或把环境变量 `MAKENSIS` 设为其完整路径。将 `package.json` 和锁文件中的版本同步为 `x.y.z`，可通过 `TRIO_RELEASE_NOTES` 设置应用显示的更新摘要。将四个发行文件一起上传到与版本一致的 `vx.y.z` 正式 Release。客户端只接受此仓库对应版本的 Windows x64 安装程序，先查询 `latest.json`，失败后尝试 GitHub Releases API。

界面位于 [`src/`](./src/)，工作流引擎和模型驱动位于 [`electron/core/`](./electron/core/)。[构建脚本](./scripts/)和[桥接资源](./resources/)随源码提供。
