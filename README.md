# Codex 增强插件

在 Windows 版 Codex 中，点一下右侧历史卡片就能回到原提问。输入框下方可以切换会话，标题栏可以查看上下文占用、输出速度和累计 Token。

当前源码版本为 **V1.03**，安装包和界面脚本版本为 `1.0.4`。

**[下载 Windows 安装包](https://github.com/JCJ333/codex-enhancement-plugin/releases/latest/download/Codex-Enhancement-Plugin-Windows.zip)** · [查看发布页](https://github.com/JCJ333/codex-enhancement-plugin/releases/latest)

## 快速开始

准备 Windows 版 Codex 和支持 `node:sqlite` 的 Node.js。推荐使用 Node.js 24。安装器也会查找 Codex 本机运行环境中的 Node.js。

1. 完整解压 `Codex-Enhancement-Plugin-Windows.zip` 到准备长期使用的可写目录。
2. 双击 **安装.cmd**。安装器校验文件，在旁边创建 `installed` 文件夹，并在开始菜单创建快捷方式。
3. 从 Codex 菜单完全退出客户端。在 Windows 开始菜单搜索并打开 **Codex Enhancement Plugin**。
4. 打开一个会话，点击右下角的 **设置**，按需调整快捷栏、历史提问、统计栏和开屏视频。

以后从开始菜单的增强插件入口启动即可。启动器会打开 Codex 并将主窗口最大化，保留 Windows 任务栏。安装包根目录的 EXE 是部署用文件，开始菜单指向带有本机配置的 `installed` 副本。

## 会话与历史提问

| 想做什么 | 操作 |
| --- | --- |
| 回到很久以前的问题 | 点击右侧历史卡片，或聚焦卡片后按 Enter、空格。插件会加载目标消息，滚动到原文并用主题强调色高亮。 |
| 找到带附件的提问 | 卡片优先展示提问正文，用文件类型标识附件。拖动边缘可调整栏宽，收起状态会自动保存。 |
| 在几个项目间切换 | 在输入框下方查看运行中和完成未读的会话。点击「更多」查找其他会话。项目可按最近主动使用时间排序。 |
| 整理快捷栏 | 从快捷栏移除会话会保留聊天记录。可在设置里恢复已移除的会话，或让会话再次活动时自动返回。 |
| 使用远程会话 | 通过 Codex 已连接的 SSH 会话查看历史并跳转。远程端尚未提供的用量显示为 `—`。 |

进入 Codex 设置时历史栏会自动收起，回到聊天后恢复之前的状态。插件支持跟随客户端语言和主题，也可手动选择简体中文或 English。

**自动重试默认开启。** 当前会话出现容量不足、503 等可重试错误，且客户端提供重试或继续操作时，插件会尝试恢复任务。同一错误持续时，重试间隔约 10 秒。可在增强设置里关闭「失败会话每 10 秒自动重试」。

## 用量与耗时

点击标题栏统计栏打开明细。可将入口放在左上角、右上角或隐藏。窗口缩窄时优先保留上下文占用。

### V1.03 时间线更新

V1.03 将单轮耗时从两种状态扩展为分阶段时间线。主轨道按互斥区段计算，所有区段合计 100%。下方阶段轨道保留原始事件的重叠关系，适合查看工具与模型事件在同一时间段内的并行情况。

- 首字等待，读取 Codex 提供的首 Token 延迟。
- 服务器等待，统计无法归入其他阶段的服务端处理时间。
- 模型推理，读取 `Reasoning` 事件的起止时间。
- 模型回复，读取 `AgentMessage` 事件的起止时间。
- 上下文压缩，读取 `ContextCompaction` 事件的耗时，并关联压缩前后的上下文变化。
- 工具执行，细分命令执行、联网搜索、文件修改、图片查看、扩展调用和协作 Agent。
- 错误与中止，在对应轮次下显示事件标记。

时间线使用会话记录中的事件区间。缺少独立起止时间的部分会归入服务器等待，Token 用量和缓存命中率继续使用 Codex 上报值。点击轮次选择框可以直接查看任意已完成轮次，事件明细显示每个阶段的持续时间和占整轮比例。

- **概览**对照最近一次请求与整段会话，查看上下文剩余空间、缓存读取、输入和输出。填入模型单价后可查看 API 费用估算。
- **趋势与轮次**展示每次请求的用量变化和上下文压缩节点。点击可定位的节点，跳回当时的提问。
- **耗时与执行摘要**列出每轮耗时、失败命令和涉及的文件。平均输出速度按整轮耗时计算，包含工具等待时间。
- **历史用量**汇总本地近 7 天和 30 天的用量。点击日历中的日期查看当天明细。

![上下文、缓存命中率与会话用量](docs/screenshots/overview.png)

<details>
<summary>查看请求趋势和历史用量截图</summary>

![请求趋势与逐轮明细](docs/screenshots/turn-trends.png)

![近 7 天、近 30 天用量与日历](docs/screenshots/usage-calendar.png)

</details>

## 自定义开屏视频

![白璃开屏动画快照](docs/screenshots/opening.jpg)

打开 **增强设置 → 开屏动画设置**。首次使用默认静音，片头与 Codex 同时启动，工作区就绪后淡出。也可以选择播放完毕后淡出，按 Esc 或单击跳过。

把自己的 MP4 或 WMV 文件放到 **`installed\videos\`** 顶层。列表按实际文件名显示，选中一条后点击「预览动画」即可查看全屏效果。设置中可以调节音量、仅在冷启动时播放，或关闭开屏动画。

随包视频 `baili.mp4` 来自 [白璃 Baili for Codex](https://github.com/chenyi380/baili-codex)，使用原项目的预渲染片头。角色和音乐的使用范围见[原项目素材说明](https://github.com/chenyi380/baili-codex/blob/6231dc24e686f06f0f9ca69cf8246e3fd5930f33/ASSET-NOTICE.md)。

## 更新与卸载

- **更新**　将新安装包解压到原安装包目录，保留 `installed`，再次运行 `安装.cmd`。安装器会备份被替换的文件并尝试热更新。启动器的变化在下次启动时生效。
- **移动目录**　移动整个文件夹后，再运行一次 `安装.cmd`，让开始菜单指向新位置。
- **卸载**　双击安装包根目录的 `卸载.cmd`。卸载器会停止对应的插件进程并清理安装目录和快捷方式。自有视频会移到旁边的 `videos-backup-<标识>`。Codex 的聊天记录与本地界面偏好保留。

## 本地数据与排查

启动器在本机回环地址开启临时调试端口，插件通过该端口加载界面，读取本地会话索引和记录。界面偏好保存在 Codex 的本地存储中，开屏设置保存在 `installed\opening.json`。插件依赖桌面端的界面结构和会话格式，客户端更新可能影响兼容性。

遇到启动问题时，在解压目录打开 PowerShell，按需执行以下检查。

```powershell
# 核对安装包文件、Node.js 和 Codex
& '.\安装.cmd' -CheckOnly

# 安装后检查启动器，并读取结果
Start-Process -FilePath '.\installed\CodexEnhancementPlugin.exe' -ArgumentList '--check' -Wait
Get-Content '.\installed\launcher-check.log'
```

启动和界面加载日志分别位于 `installed\launcher.log` 与 `installed\probe.log`。

## 从源码构建

在 Windows 仓库根目录运行 `node build.cjs`，再双击 `安装.cmd`。构建脚本调用 .NET Framework 的 C# 编译器，编译启动器并嵌入图标与 WPF 界面，最后生成安装器使用的 `SHA256SUMS.txt`。

| 文件 | 职责 |
| --- | --- |
| `Launcher.cs`、`Opening.cs`、`Opening.xaml` | 启动与最大化窗口、视频播放、就绪淡出 |
| `inject.cjs` | 读取会话、同步开屏配置和界面数据 |
| `sidebar-toggle.js` | 快捷会话、历史跳转、统计入口和设置 |
| `dashboard-data.cjs`、`dashboard-ui.js`、`dashboard.css` | 统计、图表与主题样式 |

本项目由社区独立维护，与 OpenAI 无隶属关系。

