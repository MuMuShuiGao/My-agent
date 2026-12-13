// 从 Codex 已完成的事件中提取可展示的文件路径和验证退出码。
type Entry = Record<string, unknown>;

export function isRecord(value: unknown): value is Entry {
	return typeof value === "object" && value !== null;
}

function verification(command: unknown) {
	if (!Array.isArray(command) || !command.every((part) => typeof part === "string")) return;
	const [binary, ...args] = command as string[];
	if (!binary) return;
	const program = binary
		.split(/[\\/]/)
		.at(-1)
		?.toLowerCase()
		.replace(/\.(?:exe|cmd)$/, "");
	if (program && ["bash", "sh", "pwsh", "powershell"].includes(program)) {
		const script = args.at(-1);
		// Shell wrappers can run more than one command. Only attribute an exit code to a standalone check.
		if (!script || !/^[\w./\\ -]+$/.test(script)) return;
		return directVerification(script.trim().split(/\s+/));
	}
	return directVerification([program ?? "", ...args]);
}

function directVerification(args: string[]) {
	const [program, verb, target] = args;
	if (program === "npm" && verb === "run" && ["check", "lint", "typecheck", "test"].includes(target ?? ""))
		return `npm run ${target}`;
	if (program === "npm" && verb === "test") return "npm test";
	if (program === "node" && args.includes("--test")) return "node --test";
	if (program === "git" && verb === "diff" && args.includes("--check")) return "git diff --check";
	if ((program === "go" || program === "cargo") && verb === "test") return `${program} test`;
	if (program === "pytest" || program === "tsc") return program;
}

export class CodexEvidence {
	readonly #files = new Map<string, string>();
	readonly #checks = new Map<string, number>();

	observe(item: unknown) {
		if (!isRecord(item) || (item.status !== "completed" && item.status !== "failed")) return;
		if (item.type === "FileChange" && item.status === "completed" && isRecord(item.changes)) {
			for (const [path, value] of Object.entries(item.changes)) {
				if (this.#files.size >= 5) break;
				if (!isRecord(value) || this.#files.has(path)) continue;
				const kind = value.type === "add" ? "新增" : value.type === "delete" ? "移除" : "修改";
				this.#files.set(path, `${kind} ${path.slice(0, 220)}`);
			}
		}
		if (item.type === "CommandExecution" && typeof item.exit_code === "number") {
			const label = verification(item.command);
			if (label && this.#checks.size < 5 && !this.#checks.has(label)) this.#checks.set(label, item.exit_code);
		}
	}

	lines() {
		return [
			...Array.from(this.#files.values(), (file) => `文件 · ${file}`),
			...Array.from(this.#checks, ([label, code]) => `验证 · ${label} ${code === 0 ? "通过" : `退出码 ${code}`}`),
		];
	}
}
