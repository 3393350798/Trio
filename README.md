# Trio 三重奏

**你的 AI 研发团队，由你编排。**

Trio 是一款可视化 AI 编程工具。你可以在画布上连接规划、编码、复核和验证节点，为每一步选择云端或本地模型。

[下载 Windows 版](https://github.com/3393350798/Trio/releases/latest) · [完整源码](./public/) · [工作流快速上手](./public/WORKFLOWS.md) · [自动化测试](./public/tests/)

## Windows 快速开始

1. 从 [Releases](https://github.com/3393350798/Trio/releases) 下载 `Trio-v1.0.0-windows-x64.zip`，不要选 GitHub 自动生成的源码压缩包。
2. 将 ZIP 完整解压到一个新文件夹，运行 `Trio/Trio.exe`。请保留旁边的 `resources/`、`locales/` 和 DLL 文件。运行此版本不需要安装 Node.js；使用 Git 工作树需要安装 Git。
3. 在设置中检查通知渠道。默认开启 QQ 桌面通知并指向「我的手机」，不需要时请关闭。选择一个测试用 Git 仓库，在工作流菜单中选择「零配额演练」，体验任务分配与复核。演练模拟模型输出，仍应检查工作目录、终端命令和外部集成。

真实任务需自行配置对应的 CLI、SDK、API 或本机推理服务。模型名称和可用性取决于你的服务配置。请勿将密钥、聊天记录或私有代码提交到仓库。仅为某个节点选择本地模型，不代表整个工作流离线。

## 从源码启动

项目根目录是仓库中的 **`public/`**。以下命令使用 Windows、Git、Node.js 24 和 npm，首次安装会下载 Electron 运行时。

```sh
git clone https://github.com/3393350798/Trio.git
cd Trio/public
npm ci
npm start
```

## 工作流示例

> 给订单页新增 CSV 导出，前后端都要改。

Trio 根据需求推荐并行开发流程。你可以在画布上拖线分配前后端任务，把架构复核交给本地模型。两个开发节点分别在独立的 Git 工作树中修改页面和接口。

比如，可以配置一条测试，检查没有订单时导出的 CSV 是否仍包含表头。测试失败时，根据流程设置返工或等待人工判断。未执行的验证不会记为通过。

可以从 18 套内置工作流中挑选模板，编辑节点并导出 `.trio.json` 或分享码。导入他人的模板后，请先检查命令、模型和权限，再决定是否运行。

## 开发与验证

在 `public/` 下执行：

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动 Vite 和 Electron 开发环境 |
| `npx tsc --noEmit` | 检查应用和测试的类型 |
| `npm test` | 运行编排器测试，包含模拟模型与本机回环测试 |
| `npm run build` | 构建前端、Electron 主进程和预加载脚本 |
| `npm run build:exe` | 在 Windows 生成 `release/Trio/Trio.exe` 及其运行文件，分发时保留整个 `Trio` 文件夹 |

界面位于 [`public/src/`](./public/src/)，工作流引擎和模型驱动位于 [`public/electron/core/`](./public/electron/core/)。[构建脚本](./public/scripts/)和[桥接资源](./public/resources/)随源码提供。
