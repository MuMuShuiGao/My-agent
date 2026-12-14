# NOW

> 状态：生效中
> 摘要：当前进度快照与断点，新会话从这里接上
> 更新：2026-12-14 12:34

## 在做什么

已按确认方案从仓库移除独立 Pi CLI、agent、evals 和配套工具，只保留 p2 产品线及其共享包、Mac 客户端和外部集成。本次提交同时包含两项 Windows 修复及其回归测试。

## 断点说明

拆除时的干净安装、正常与离线构建、Durable 恢复测试 44 项和工程脚本测试 4 项均通过。当时 Windows 上的两项失败也能在拆除前复现。

本轮已修复本地 Bash 工具误用 PowerShell、附件目录继承上级授权两个问题。Windows 上复跑原 13 个测试文件，73 项全部通过，无跳过。另测独立 PowerShell 工具选择通过。新增权限检查在旧实现上按预期失败。根目录和 p2 的 npm run check 均通过。详见[验证记录](refactor/remove-pi-cli.md)。

提交前再次运行 Windows 回归，73 项通过，0 跳过。根目录和 p2 检查、浏览器打包检查、工程脚本测试 4 项均通过。清理了共享包注释中过期的同步指引。保留 Git 中供三个工作流引用的上游贡献指南，工作区中该文件的删除未纳入本次提交。

## 下一步

两项 Windows 故障均已关闭。本轮未在 macOS 或 Linux 复验，跨平台回归时需确认附件文件权限为 0600、目录权限为 0700。

## 本轮改动过哪些文档

- [ADR-0003](decisions/0003-windows-bash.md) 和 [ADR-0004](decisions/0004-windows-upload-access.md) 记录解释器选择和附件访问控制的取舍。
- [索引](INDEX.md)、[运行时设计](design/p2-runtime.md) 与[拆除验证记录](refactor/remove-pi-cli.md) 已同步。
