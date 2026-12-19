<h1 align="center"><img src="./docs/images/trio.svg" width="40" alt=""> Trio</h1>

<p align="center"><strong>Let AI work in parallel; you decide what to merge.</strong><br>
Describe the goal once, then review the plan, changes, and evidence before merging.</p>

<p align="center">
  <a href="https://github.com/ZaneLiu114514/Trio/releases/latest"><strong>Download latest ↗</strong></a> ·
  <a href="./docs/media/trio-demo.mp4">Watch the demo</a> ·
  <a href="https://github.com/ZaneLiu114514/Trio/issues">GitHub Issues</a> ·
  <a href="./README.md">简体中文</a>
</p>

<p align="center">
  <img src="./docs/images/route.png" width="900" alt="Trio previews a route for a project list search and pagination task">
</p>

Trio is a desktop AI coding workspace for routing tasks, running models in separate Git worktrees, reviewing changes independently, and keeping the final merge decision with you. Small edits can go straight to one model; larger frontend and backend tasks can be split into parallel work.

## Download and install

Choose Windows x64, macOS Apple Silicon, or Linux x64 from the [latest release](https://github.com/ZaneLiu114514/Trio/releases/latest). Packaged apps include their runtime, so Node.js is not required. Windows builds are unsigned; macOS builds are not Developer ID signed or notarized. Check the release's `SHA256SUMS.txt` before opening a download.

## What you can do

- Describe a feature and preview who will handle it before sending.
- Use the workflow canvas to drag nodes, connect stages, change models, and save reusable templates.
- Split frontend and backend work into isolated Git worktrees.
- Keep independent review, terminal verification, failure decisions, and manual merge in the same run.
- Connect API services, local CLIs, or local models to individual nodes.

## Quick start

1. Install Trio and choose a Git project with at least one commit.
2. Start a new conversation and describe the task. Review the proposed route and minimum call count.
3. Start directly, or choose **固定当前流程** to edit the workflow yourself.
4. Inspect the diff and actual verification records before merging.

For a zero-quota workflow preview, import [Project list · search and pagination](./docs/examples/project-list.trio.json) from the workflow menu. The file uses `dry_run_sim`, so it does not call a cloud model or build a production feature. Switch nodes to configured channels before running a real task.

The [whiteboard reconnect example](./docs/examples/whiteboard.trio.json) is an optional conflict-review exercise. It is not the main product example, and its simulated notes do not represent a complete whiteboard implementation.

## Models and local services

Configure a CLI, SDK, API endpoint, or local model from **设置 → 通道与凭据** and **设置 → 系统与自定义模型 → 本地模型**. The available models, quotas, and costs depend on your setup. A local model only affects the node to which it is bound; other nodes, tools, commands, and notifications may still use the network.

See the [workflow guide](./WORKFLOWS.md) for routing, local models, verification gates, sharing, and failure decisions. Trio is licensed under [GNU AGPL-3.0-only](./LICENSE). Remove credentials and private information before opening an issue.
