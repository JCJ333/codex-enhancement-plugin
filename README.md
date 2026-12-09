# Codex 增强插件 · Codex Enhancement Plugin

Windows 版 Codex 的会话工具。右侧历史卡片可以跳回原提问，顶部仪表盘可以查看上下文余量、缓存读取、逐轮耗时，以及最近 30 天的用量。

通过 Codex 桌面端连接的 SSH 会话也支持历史提问跳转和高亮。收到远程用量后，顶部显示上下文占用、会话累计 Token 和缓存命中率。远程用量尚未到达时，相关指标显示 `—`。

**[下载 Windows 安装包](https://github.com/JCJ333/codex-enhancement-plugin/releases/latest/download/Codex-Enhancement-Plugin-Windows.zip)**

## 实机截图

### 会话概览与 Token 明细

同一面板内对照会话累计和最近一次请求。下图这次请求用了 74,711 个输入 Token，其中 68,992 个来自缓存。

![会话概览与展开的 Token 明细表](docs/screenshots/overview.png)

### 趋势与轮次

选择柱子可查看对应请求的输入量、增量、缓存读取和输出，再跳回原提问。

![青绿色请求趋势图与逐轮明细](docs/screenshots/turn-trends.png)

### 历史用量

颜色深浅表示每日用量。点击某一天可查看当天的 Token 总数。

![近 7 天、近 30 天用量与逐日日历](docs/screenshots/usage-calendar.png)

## 安装与卸载

1. 安装 Windows 版 Codex 桌面应用，以及支持内置 `node:sqlite` 的 Node.js（如 Node.js 24）。
2. 完整解压 `Codex-Enhancement-Plugin-Windows.zip`，双击 `安装.cmd`。
3. 首次使用时完全退出 Codex，再从开始菜单的 **Codex Enhancement Plugin** 快捷方式启动，打开一段对话即可。

安装文件位于 `安装.cmd` 同级的 `installed` 子目录。运行同级的 `卸载.cmd` 可移除插件目录及其快捷方式，保留源码和安装包。移动安装包后可重新运行安装命令，更新开始菜单的目标路径。插件依赖 Codex 桌面端的内部界面和本地会话格式，客户端更新可能影响兼容性。

从旧版迁移时，可先用原安装目录中的卸载命令清理旧副本，再运行新版安装命令。

## 源码与构建

| 文件 | 用途 |
| --- | --- |
| `Launcher.cs` | 定位 Windows 应用包，启动 Codex 和本机增强进程 |
| `inject.cjs` | 读取当前用户的会话数据库和日志，通过本机回环连接刷新界面 |
| `sidebar-toggle.js` | 历史面板、会话快捷栏、项目排序和界面设置 |
| `dashboard-data.cjs` | 从本地会话记录汇总用量和耗时 |
| `dashboard-ui.js`、`dashboard.css` | 仪表盘视图、图表、明细表和主题样式 |

仓库内的 `CodexEnhancementPlugin.exe` 由 `Launcher.cs` 编译，是增强启动器。要从源码重新编译并更新安装器使用的 SHA-256 清单，在仓库目录运行 `node build.cjs`。构建使用 Windows 自带的 .NET Framework C# 编译器。工具通过回环调试端口连接本机 Codex，读取的对话和用量用于本地展示。

