# 项目索引

> 状态：生效中
> 摘要：docs/ 全部文档的总目录，进项目先看这里

**项目一句话**：My-agent 帮助个人用户提问、处理项目文件并跟进日常事项。

**代码在哪**：[p2 应用](../apps/p2/)、[业务插件](../apps/p2/plugins/)、[运行时](../packages/durable/)。

---

## 清单

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [AGENTS.md](../AGENTS.md) | 生效中 | 新会话开工前必读——先读 docs/，再动代码 |
| [decisions/0002-p2-runtime.md](decisions/0002-p2-runtime.md) | 生效中 | 保留 p2 的 Durable 执行链和共享基础设施，移除独立 Pi CLI |
| [refactor/remove-pi-cli.md](refactor/remove-pi-cli.md) | 生效中 | 拆除 CLI 工作区及构建依赖，验证 p2 独立运行 |
| [decisions/0001-session-handoff.md](decisions/0001-session-handoff.md) | 生效中 | 用 NOW 交接进度，用 INDEX 定位设计与决策，用 ADR 保留取舍 |
| [decisions/0003-windows-bash.md](decisions/0003-windows-bash.md) | 生效中 | Windows 本地 Worker 遇到 PowerShell 或 cmd 时交给 Durable 查找 Bash |
| [decisions/0004-windows-upload-access.md](decisions/0004-windows-upload-access.md) | 生效中 | Windows 用访问控制列表限制本地附件，其他平台保留目录和文件权限位检查 |
| [decisions/0005-repository-governance.md](decisions/0005-repository-governance.md) | 生效中 | 移除 Pi 的贡献审批与工单分派，保留工程自动化 |
| [NOW.md](NOW.md) | 生效中 | 当前进度快照与断点，新会话从这里接上 |
| [projectneed.md](projectneed.md) | 草案 | 个人用户可以在同一助手中提问、处理项目文件、跟进事项和查看用量 |
| [WORKFLOW.md](WORKFLOW.md) | 生效中 | 从领需求到提交的流程、提交信息规范，以及每一步该动哪个文档 |
| [writing-rules.md](writing-rules.md) | 生效中 | 文档书写规范：分层、状态行、什么能改什么不能改 |
| [decisions/README.md](decisions/README.md) | 生效中 | ADR 目录的收录边界与命名规则 |
| [design/README.md](design/README.md) | 生效中 | 定论设计的收录边界 |
| [design/p2-runtime.md](design/p2-runtime.md) | 生效中 | 从 Web 和 TUI 追踪一次模型请求、工具执行与会话恢复 |
| [refactor/README.md](refactor/README.md) | 生效中 | 重构专项的收录边界与开工前置条件 |
| `templates/` | — | 6 份模板：adr / prd / design / refactor / milestone / incident。目录本身无状态，模板自带的 `草案` 是占位提醒 |

`decisions/`、`design/`、`refactor/` 下每新增一份文档，就在这里补一行——格式是「链接 + 状态 + 说明」，状态照抄该文档头部的 `> 状态：`，说明照抄 `> 摘要：`。改名或删文档同样要回来改这张表。

---

## 阅读顺序

新会话先读 [NOW.md](NOW.md)，再查本索引，按任务阅读相关 ADR 和设计文档。首次接触项目时补读 [需求草案](projectneed.md)。开工前按 [项目说明](../AGENTS.md) 复述断点。
