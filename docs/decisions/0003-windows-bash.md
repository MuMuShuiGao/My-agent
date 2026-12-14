# ADR-0003：Windows 本地 Bash 的解释器选择

> 状态：生效中
> 摘要：Windows 本地 Worker 遇到 PowerShell 或 cmd 时交给 Durable 查找 Bash
> 日期：2026-12-14 ｜ 关联：[p2 执行链](../design/p2-runtime.md)

## 决策

本地 Worker 创建执行环境时，若 Windows 的 `SHELL` 指向 PowerShell、pwsh 或 cmd，不将其传作 Bash 路径。两个本地执行后端共用这个判断。显式 Bash 路径、其他自定义解释器、远程配置和独立 PowerShell 工具保持原有行为。

## 背景

终端测试的折叠行已出现，展开后实际显示的是 Bash 调用失败。启动器的 `SHELL` 指向 Windows PowerShell，Worker 将它作为自定义路径传入，跳过了 Durable 的 Git Bash 查找。PowerShell 执行了追加文件操作，随后找不到 `printf`，导致卡片始终缺少预期输出。只在隔离进程移除这项覆盖，原断言即通过。

## 备选方案

| 方案 | 代价 | 结论 |
| --- | --- | --- |
| 在本地环境入口识别不兼容的解释器 | 依赖可用的 Bash | **采纳**，复用已有查找逻辑，避免改变远程环境 |
| 仅清理测试进程的环境 | 实际启动器仍会复现错误 | 否决，真实工具依然会收到错误的解释器 |
| 把测试命令改成两种解释器都认识的命令 | 无法发现 Bash 语义丢失 | 否决，写入编码和换行也可能不同 |

## 影响与复查条件

TUI 测试在 Windows 上显式注入 PowerShell 路径，仍要求嵌套 Bash 和读取调用成功、输出正确、图表可见。若新增按工具指定本地解释器的配置，或 Durable 统一处理启动器设置，再评估这层判断。
