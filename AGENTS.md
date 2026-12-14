# 项目说明

> 状态：生效中
> 摘要：新会话开工前必读——先读 docs/，再动代码

## 动代码之前，按顺序读这三份

1. [`docs/NOW.md`](docs/NOW.md) — 它写的就是当前事实，包括“改到一半、没验证”。**不要**凭代码或印象推测项目进度。
2. [`docs/INDEX.md`](docs/INDEX.md) — 定位与本次任务相关的 ADR（架构决策记录）和设计文档。
3. 相关的 [`docs/decisions/NNNN-*.md`](docs/decisions/) — 不要跳过 ADR 直接改设计，备选方案表里写了哪些路已经否掉过。

读完先回一句：在做什么 + 下一步 + 你看到的与 NOW.md 不一致之处。不一致就先确认，别直接改。

## 例外：项目还没起步

若 `docs/NOW.md` 里还是 `<尖括号占位>`，说明这是刚拷进来的空模板，上面那套“复述断点”不适用——没有断点可复述。此时先问清要做什么，填 [`docs/projectneed.md`](docs/projectneed.md) 和 `docs/NOW.md`，手上已有选型结论就顺手建第一条 `docs/decisions/0001-*.md`，填完才动代码。

## 六条硬规则

| 情况 | 动作 |
| --- | --- |
| 有方案被否掉 | 当场用 [`docs/templates/adr.md`](docs/templates/adr.md) 建一条 ADR，备选方案与否决理由不能省 |
| 要推翻已生效的 ADR | 新开一条，旧的只把状态行改成 `已废弃（被 NNNN 取代）`，正文不动 |
| 写 `docs/projectneed.md` | 只写需求层。技术栈、表结构、接口契约、排期都不进——架构约束剥掉实现名翻译成产品语言 |
| 要把环境信息写进 docs | **标识值不进**：IP、域名、主机名、端口、账号与家目录路径、密钥口令。写性质不写值，硬件规格用量级表述（见 [`docs/writing-rules.md`](docs/writing-rules.md) §9） |
| 任务结束、会话要断 | **无条件更新 [`docs/NOW.md`](docs/NOW.md)**，含 `> 更新：` 时间 |
| 要写提交信息 | 标题 `<type>(<scope>): <subject>`，type 照 [`docs/WORKFLOW.md`](docs/WORKFLOW.md) §4 的表判，不许 `update` / `修改` / `WIP` 这类空词。正文最后一行写验证口径，没验证就照实写“未验证” |

完整流程见 [`docs/WORKFLOW.md`](docs/WORKFLOW.md)，书写约束见 [`docs/writing-rules.md`](docs/writing-rules.md)。

## My-agent 的架构与开发入口

My-agent 是基于 p2 的自托管个人助手。用户从 Web 或终端发起请求，p2 组织会话和插件，Durable 调度模型请求与工具调用。工具结果回到会话后，模型可以继续处理，界面展示进度和结果。

```text
Web / TUI → p2 服务与 Worker → Durable → pi-ai → 模型供应商
                                 ├─ 工具任务 → 执行环境
                                 └─ 会话与任务状态 → Chord / 存储
```

| 要改的行为 | 先看哪里 |
| --- | --- |
| 服务启动、会话分发 | [hosts](apps/p2/src/hosts/)、[runtime](apps/p2/src/runtime/) |
| 今日、AI 用量、编程工具等产品功能 | [p2 插件](apps/p2/plugins/)、[外部集成](integrations/) |
| Web 和终端交互 | [Web](apps/p2/src/web/)、[TUI](apps/p2/src/tui/)、[共享终端组件](packages/tui/) |
| 任务调度、模型轮次、工具恢复 | [Durable](packages/durable/src/harness/) |
| 状态与事务 | [Durable 会话](packages/durable/src/session/)、[Chord](packages/chord/) |
| 模型供应商适配 | [pi-ai](packages/ai/) |

本仓库只维护 p2。运行时边界见 [p2 执行链](docs/design/p2-runtime.md)，原双运行时的架构图和取舍见 [ADR-0002](docs/decisions/0002-p2-runtime.md)。

## p2 插件、Web 与 TUI

- 编写或审查 p2 插件（服务端、Worker、契约、存储）之前，完整阅读并遵循 [插件实践](apps/p2/docs/plugin-practices.md)。
- 构建或修改 p2 Web 界面前，加载并遵循 [p2 UI 规范](.pi/skills/p2-ui.md)。
- 修改终端交互时，先区分 p2 应用快捷键和共享组件按键。检查 [p2 键位定义](apps/p2/src/tui/keybindings.ts) 和共享的 `TUI_KEYBINDINGS`，保持可配置。

## Durable 运行时

修改任务推进逻辑时，沿 [生成阶段](packages/durable/src/harness/generation.ts)、[调度器](packages/durable/src/harness/scheduler.ts) 和 [工具执行](packages/durable/src/harness/tool.ts) 核对检查点。区分“外部操作已发生”和“工具结果已提交”。只有可安全重复执行的工具才能声明 `replay: "safe"`。

## 沟通与解释

先说明问题和动机，再用具体例子说明方案，最后给出实现细节。复杂系统先展示全景和数据流。

- Keep answers short and concise
- No emojis in commits, issues, PR comments, or code
- No fluff or cheerful filler text (e.g., "Thanks @user" not "Thanks so much @user!")
- Technical prose only, be direct
- Use concise, clear, simple language. Define unavoidable jargon before using it.
- Explain non-trivial designs and problems as: problem, concrete example or short trace, then solution. State why the solution is necessary and distinguish it from optional complexity.
- Prefer concrete behavior and small illustrations over abstract summaries, dense terminology, or unexplained lists of changes.
- When the user asks a question, answer it first before making edits or running implementation commands.
- When responding to user feedback or an analysis, explicitly say whether you agree or disagree before saying what you changed.

## TypeScript 与代码质量

- Read files in full before wide-ranging changes, before editing files you have not fully inspected, and when asked to investigate or audit. Do not rely on search snippets for broad changes.
- Before recommending a fix design, check how sibling implementations (other adapters, providers, commands) handle the same concern, and follow that pattern. If you deviate, say why.
- No `any` unless absolutely necessary.
- Never tell the members of a typed union apart with `in` (`"report" in entry`): make it a tagged union (a `kind` field) and switch on the tag. `in` is only for values of unknown type at a trust boundary (wire input, files, Node errors), for feature detection, and for stored or frozen wire formats that a version bump would have to change (say so in a comment).
- No runtime checks of values whose types TypeScript already guarantees (no `typeof`/`instanceof`/`Array.isArray`/shape guards on typed parameters, typed callback results or typed declarations). Validate only at decided trust boundaries (wire input, schema-checked arguments and params).
- Never compare values by serializing them (`JSON.stringify`, canonical JSON, a joined text key): it allocates on every comparison, also when nothing changed. Compare by identity where the value is shared, else field by field (a set of names: same size and each name in the other). Where a text key is unavoidable (a `Map` key), build it once and keep it.
- Inline single-line helpers that have only one call site.
- Check node_modules for external API types; don't guess.
- **No inline imports** (`await import()`, `import("pkg").Type`, dynamic type imports). Top-level imports only.
- Never remove or downgrade code to fix type errors from outdated deps; upgrade the dep instead.
- Use only erasable TypeScript syntax (Node strip-only mode) in code checked by the root config (`packages/*/src`, `packages/*/test`): no parameter properties, `enum`, `namespace`/`module`, `import =`, `export =`, or other constructs needing JS emit. Use explicit fields with constructor assignments.
- Always ask before removing functionality or code that appears intentional.
- Do not preserve backward compatibility unless the user asks for it.
- Never hardcode key checks (e.g. `matchesKey(keyData, "ctrl+x")`). Add defaults to `TUI_KEYBINDINGS` (`packages/tui`) or the p2 keymap (`apps/p2/src/tui/keybindings.ts`) so they stay configurable.
- Never modify `packages/ai/src/models.generated.ts` directly; update the catalog definitions in `packages/ai/catalog/` instead (see its README), then regenerate. Including the resulting `models.generated.ts` diff is always OK, even if regeneration includes unrelated upstream model metadata changes. The generated model data in `packages/ai/src/providers/data/` is gitignored: never stage it, and don't look for it in git history.

## Chord v2 专项规范

Binding for Chord v2 (`packages/chord/src/`) and its tests, when writing and when reviewing. The model is pi-durable's source.

- Files: one concept per file, named after it; no one-helper files, no grab-bag files. First line: a comment saying what the file is for. Order: imports, exported types, then the public entry point first and its helpers below it in the order they are used; constants right above their first user. A blank line between top-level declarations. Split files by concept, never by size: one concept may take a long file (up to about 1,000 lines is fine); a second concept in a file is the reason to split.
- Functions: every export has a one-line doc comment saying what it does or guarantees. Inline comments explain a non-obvious why (cost, race, decided rule), never what the next line does. Short functions with one job (about 40 lines needs a reason; one `switch` over a tagged union is fine). No boolean flag parameters that switch behaviour: two functions or a tagged value. Never write the same lines twice. Context last: required args, then `context`/`ctx` (always required, as in Durable; optional only on error-reporting paths), then optional args.
- Types and checks: tagged unions for every state and result. Casts only where TypeScript cannot express a decided invariant, each with a short why. Every remaining runtime check names the trust boundary it serves (wire input, schema-checked params and arguments, declaration policy the types cannot express). Same-host values are plain data, immutable by convention: never copied, frozen or walked to enforce it; freeze only Chord-owned metadata when a decision says so. No defensive code against broken adapters, callers or our own modules.
- Cost and memory: no hot-path work a decision did not ask for (walks, copies, compilations, per-call allocations). The function doing counted work counts it through its context; call sites never count for others. Caches are `WeakMap`s keyed by their owner, each with a GC test; no module-level strong caches.
- Names and API: the design's vocabulary (`params`, `binding`, `principal key`), no invented synonyms; decided `ChordError` codes and reasons. Export only what a later layer or app needs. No dev or test modes, no unrequested options.
- Tests: one test file per source file, one `describe` per mechanism, the layer spec's test list case by case; cost guards through the in-memory telemetry adapter; GC tests for every cache and binding. Every slice also adds one or more runnable examples in `packages/chord/test/examples/NN-topic.ts`, one topic each, numbered across slices, written as references for Chord's users (Durable's `test/examples/` format: header with what it shows and how to run it, commented steps, printed results).
- Slices: Chord v2 is built in vertical slices (`packages/chord/docs/slices.md`). Implementers and reviewers read the slice spec, the feature map in `slices.md` and the whole of `packages/chord/docs/design.md` in full, and check the work against all three; slice specs cite design sections for orientation, not as a reading limit.
- Deferred work: anything left to a later slice goes into the section "Carry-over" of `packages/chord/docs/slices.md` under that slice, in the same change; a slice's spec and build include every entry of its section.
- Before reporting: re-read every changed file top to bottom as a stranger would; each file must be understandable without jumping around. Then `npm run check` and the layer's tests.

## 审查汇报

- When reviewers (subagents or other sessions) report while others are still reviewing, do not summarize or relay their findings piecemeal. Wait until every report is in, then give one report that covers all of them.

## 构建与测试

- After code changes (not docs): `npm run check` (full output, no tail). Fix all errors, warnings, and infos before committing. Does not run tests.
- `apps/p2` is outside the root check and the root tests. After p2 changes also run `cd apps/p2 && npm run check`. The p2 suite is `cd apps/p2 && npm test` (TUI tests need Node >=26.5.1, browser tests need `CHROMIUM_BIN`).
- Run `npm run build` whenever something needs built output (`dist/`): tests or benchmarks that import built packages, Durable's workerd suite. The full suites of Chord and Durable need it: Chord's tests that start Node processes or bundle with esbuild load workspace packages from `dist/` (the rest run from source by its vitest config), and Durable imports pi-ai's `utils/*`, which have no source export. Never use it to type check or lint: that is `npm run check`, the preferred check.
- Never run `npm test` unless requested by the user.
- Never run the full vitest suite directly: it includes e2e tests that activate when endpoint/auth env vars are present. For all non-e2e tests, run `./scripts/test.sh` from the repo root. It runs `packages/*` only. Otherwise run specific tests from the package root:
  - Vitest: `node "$(git rev-parse --show-toplevel)/node_modules/vitest/dist/cli.js" --run test/specific.test.ts`
  - `packages/tui` (`node:test`): `node --test test/specific.test.ts`
- If you create or modify a test file, run it and iterate on test or implementation until it passes.
- When regressions tests for fixing a github issue, add a comment with the github issue number next to the test.
- For ad-hoc scripts, `write` them to a temp file (e.g. `/tmp`), run, edit if needed, remove when done. Don't embed multi-line scripts in `bash` commands.
- Never commit unless the user asks.

## 依赖与安装安全

- Treat npm dep and lockfile changes as reviewed code. Direct registry deps, including internal workspace deps, stay pinned to exact versions.
- When updating `undici`, you MUST read its changelog/release notes for the target version and evaluate whether any changes may affect functionality before applying the update.
- Hydrate/update locally with `npm install --ignore-scripts`; clean/CI-style with `npm ci --ignore-scripts`. Don't run lifecycle scripts unless the user asks.
- If dep metadata changes, refresh `package-lock.json` with `npm install --package-lock-only --ignore-scripts`.
- Pre-commit blocks lockfile commits unless `PI_ALLOW_LOCKFILE_CHANGE=1`. Don't bypass unless the user wants the lockfile change committed.

## Git

Multiple sessions may be running in this cwd at the same time, each modifying different files. Git operations that touch unstaged, staged, or untracked files outside your own changes will stomp on other sessions' work. Follow these rules:

Committing:

- Only commit files YOU changed in THIS session.
- Stage explicit paths (`git add <path1> <path2>`); never `git add -A` / `git add .`.
- Before committing, run `git status` and verify you are only staging your files.
- `packages/ai/src/models.generated.ts` may always be included alongside your files.
- 提交信息统一遵循 [开发流程 §4](docs/WORKFLOW.md)，提交前核实正文中的验证结果。

Never run (destroys other agents' work or bypasses checks):

- `git reset --hard`, `git checkout .`, `git clean -fd`, `git stash`, `git add -A`, `git add .`, `git commit --no-verify`.

If rebase conflicts occur:

- Resolve conflicts only in files you modified.
- If a conflict is in a file you did not modify, abort and ask the user.
- Never force push.

## 上游 Issues 与 PR

When reviewing PRs:

- Do not run `gh pr checkout`, `git switch`, or otherwise move the worktree to the PR branch unless the user explicitly asks.
- Use `gh pr view`, `gh pr diff`, `gh api`, and local `git show`/`git diff` against fetched refs to inspect PR metadata, commits, and patches without changing branches.
- If you need PR file contents, fetch/read them into temporary files or use `git show <ref>:<path>` without switching branches.

When creating issues:

- Add `pkg:*` labels for affected packages (`pkg:ai`, `pkg:tui`); use all that apply.

When posting issue/PR comments:

- Write the comment to a temp file and post with `gh issue/pr comment --body-file` (never multi-line markdown via `--body`).
- Keep comments concise, technical, in the user's tone.
- End every AI-posted comment with the AI-generated disclaimer line specified by the originating prompt (e.g. `This comment is AI-generated by `/wr``).

When closing issues via commit:

- Include `fixes #<number>` or `closes #<number>` in the message so merging auto-closes the issue. For multiple issues, repeat the keyword per issue (`closes #1, closes #2`); a shared keyword (`closes #1, #2`) only closes the first.

## 包变更日志

Location: `packages/*/CHANGELOG.md` (one per package).

Sections under `## [Unreleased]`: `### Breaking Changes` (API changes requiring migration), `### Added`, `### Changed`, `### Fixed`, `### Removed`.

Rules:

- All new entries go under `## [Unreleased]`. Read the full section first and append to existing subsections; never duplicate them.
- Released version sections (e.g. `## [0.12.2]`) are immutable; never modify them.
- Do not create changelog entries when the work targets a branch other than `main`

Attribution:

- Internal (from issues): `Fixed foo bar ([#123](https://github.com/earendil-works/pi/issues/123))`
- External contributions: `Added feature X ([#456](https://github.com/earendil-works/pi/pull/456) by [@username](https://github.com/username))`

## 发布

For release preparation, publishing, verification, or recovery, load and follow [.pi/skills/release.md](.pi/skills/release.md).

## 规则冲突

If the user's instructions conflict with any rule in this document, ask for explicit confirmation before overriding. Only then execute their instructions.
