# My-agent 的 p2 执行链

> 状态：生效中
> 摘要：从 Web 和 TUI 追踪一次模型请求、工具执行与会话恢复
> 依据：[ADR-0002](../decisions/0002-p2-runtime.md)

## 入口与职责

同一套 p2 服务承接问答和项目操作。Web 和终端分别呈现会话，任务的执行进度由 Worker 中的 Durable 管理。

```text
Web ─┐
     ├─ p2 Server ─ Worker ─ Durable Harness
TUI ─┘                         ├─ 模型请求 → pi-ai → 供应商
                               ├─ 工具任务 → 插件与执行环境
                               └─ 会话提交 → 文档状态与存储
```

| 跟踪位置 | 读什么 |
| --- | --- |
| [应用入口](../../apps/p2/src/hosts/) | 服务启动、Web 资源与终端连接 |
| [Worker](../../apps/p2/src/runtime/worker.ts) | 装配插件、模型和存储，打开会话运行时 |
| [生成阶段](../../packages/durable/src/harness/generation.ts) | 准备上下文、调用模型、处理工具请求和结束条件 |
| [调度器](../../packages/durable/src/harness/scheduler.ts) | 根据任务状态推进、等待或恢复 |
| [工具任务](../../packages/durable/src/harness/tool.ts) | 执行调用、提交结果、处理异常 |
| [会话](../../packages/durable/src/session/) | 协调状态读写和持久化提交 |

## 一次读取项目文件的请求

1. 用户选择项目并提问。p2 将输入送到对应会话，Durable 准备上下文，pi-ai 负责和模型供应商通信。
2. 若模型请求读取文件，Durable 记录调用意图并调度工具。工具读取选定环境中的文件，将结果写回会话。
3. 下一次模型请求带上工具结果。回答完成后，界面从会话状态展示结果。终端渲染仍依赖 [pi-tui](../../packages/tui/)。

## 边界与恢复

持久化存储保留已提交状态。重新打开时调度器根据检查点处理未完成任务。进程崩溃时正在进行的模型请求按重试策略处理，不能保证从上一个输出字符继续。工具只有声明安全重放才可自动再执行。涉及外部写入时，工具需要自行处理重复操作或核对结果。

根目录与 p2 的 TypeScript 配置需要指向相同的共享包源码。用 [Web 源码测试](../../apps/p2/test/p2/web-sources.test.ts) 核对别名和浏览器构建，避免依赖本地残留的构建产物。

## Windows 本地执行

- [Worker](../../apps/p2/src/runtime/worker.ts) 将本地 Bash 命令交给兼容的解释器。启动器指定 PowerShell 或 cmd 时，Durable 自动查找 Bash。需要可用的 Bash，例如 Git for Windows 自带的 Git Bash。PowerShell 命令仍可使用独立工具。见 [ADR-0003](../decisions/0003-windows-bash.md)。
- [文件插件](../../apps/p2/plugins/files/uploads.ts) 在写入本地附件副本前，用系统 Windows PowerShell 为会话上传目录设置访问控制列表。存储必须支持 ACL。保护失败时消息不会携带未受保护的新副本继续提交。见 [ADR-0004](../decisions/0004-windows-upload-access.md)。
