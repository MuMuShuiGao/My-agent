# My-agent

My-agent 是基于 [Pi 的 p2](apps/p2/) 开发的自托管个人助手。你可以在浏览器里提问、处理项目文件，也可以在「今日」查看待跟进事项、Codex 会话进展和 Brain 资料更新。

## 快速开始

需要 Node.js 22.19 或更高版本。首次使用时，在仓库根目录安装依赖、构建并启动服务。

```sh
npm install --ignore-scripts
npm run build
npm run start --workspace p2
```

1. 打开 [本地页面](http://127.0.0.1:8788)，输入终端打印的一次性登录令牌。
2. 在 **Providers** 中配置模型供应商，填入 API Key 或按提示登录。
3. 打开 **Ask Pi** 提问，或进入**项目工作区**，让助手阅读代码、修改文件或执行命令。

日常启动只需运行 `npm run start --workspace p2`。问答和编程都由 p2 处理。终端界面需要 Node.js 26.5.1 或更高版本，在另一个终端运行 `npm run tui --workspace p2`。

## 本地配置

默认端口为 `8788`，数据目录为 `~/.pi/p2`。可在启动前设置 `PORT` 和 `P2_DATA_DIR`。其他配置见 [p2 使用说明](apps/p2/README.md)。

### 本机免登录（可选）

仅建议在独占且可信的电脑上启用。先停止服务，再在 PowerShell 中运行：

```powershell
$env:P2_LOCAL_NO_AUTH = "1"
npm run start --workspace p2
```

启用后，本机其他用户和进程也能通过 `127.0.0.1` 或 `localhost` 获得所有者权限，包括操作文件和执行命令。退出登录后仍可直接访问。隧道和中继访问仍需认证。

要恢复登录验证，在同一 PowerShell 窗口运行 `Remove-Item Env:P2_LOCAL_NO_AUTH`，然后重启服务。

### AI 用量

从侧边栏打开 **AI 用量**。各卡片独立配置，按需启用。

| 卡片 | 数据来源与配置 |
| --- | --- |
| Codex | 读取服务所在电脑上已登录的 Codex 账号额度。可用 `P2_CODEX_EXECUTABLE` 指定程序路径，用 `CODEX_HOME` 指定账号目录。 |
| Qoder CN | 安装并登录 Qoder CLI CN，或配置 `QODERCN_PERSONAL_ACCESS_TOKEN`。可用 `P2_QODER_EXECUTABLE` 指定程序路径。 |
| DeepSeek Harness | 在 Harness 插件管理器中从本地目录安装 [用量插件](integrations/deepseek-harness/)，再重新打开对应配置。插件每分钟导出一次余额和可用的用量统计。 |

## 开发入口

| 目录 | 职责 |
| --- | --- |
| [apps/p2](apps/p2/) | 应用服务、Web 界面和终端界面 |
| [apps/p2/plugins](apps/p2/plugins/) | [个人首页](apps/p2/plugins/personal-dashboard/)、[AI 用量](apps/p2/plugins/ai-usage/)、[编程工具](apps/p2/plugins/coding-tools/)等功能 |
| [packages/durable](packages/durable/) | 管理会话、任务和工具调用 |
| [packages/ai](packages/ai/) | 对接模型供应商 |
| [integrations](integrations/) | 与外部应用集成 |

根目录检查不覆盖 p2。修改应用代码后，在仓库根目录运行两项检查。

```sh
npm run check
npm run check --workspace p2
```

开发约定见 [AGENTS.md](AGENTS.md)。[p2 执行链](docs/design/p2-runtime.md) 介绍模型、工具和会话恢复。[ADR-0002](docs/decisions/0002-p2-runtime.md) 保留拆分前的架构图与移除独立 Pi CLI 的理由。

## 上游与许可

`p2-base` 标签记录了项目起点 [Pi c4031cf](https://github.com/earendil-works/pi/commit/c4031cfac9e6cea7141c73dc2548c5c2eef301fd)。本项目采用 [MIT 许可证](LICENSE)。
