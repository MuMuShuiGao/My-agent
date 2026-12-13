// Extracts visible Codex replies and compares Brain notes with the last locally observed version.
import { open, realpath } from "node:fs/promises";
import { extname, isAbsolute, join, relative, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CodexEvidence, isRecord as record } from "./brief-evidence.ts";
import { folderKey } from "./paths.ts";

function excerpt(value: string, limit: number) {
	const text = value.trim();
	return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function changedLines(before: string, after: string) {
	const oldSections = sections(before);
	const newSections = sections(after);
	const excerpts: string[] = [];
	for (const title of new Set([...newSections.keys(), ...oldSections.keys()])) {
		const oldLines = new Map(oldSections.get(title));
		const added: string[] = [];
		for (const [line, count] of newSections.get(title) ?? []) {
			const previous = oldLines.get(line) ?? 0;
			oldLines.delete(line);
			if (count > previous && added.length < 2) added.push(`新增 ${excerpt(line, 160)}`);
			if (count < previous) oldLines.set(line, previous - count);
		}
		const removed = [...oldLines.keys()].slice(0, 2).map((line) => `移除 ${excerpt(line, 160)}`);
		if (added.length || removed.length) excerpts.push([title || "正文开头", ...removed, ...added].join("\n"));
	}
	return excerpts.length
		? [
				"与上次记录相比",
				...excerpts.slice(0, 4),
				...(excerpts.length > 4 ? [`另有 ${excerpts.length - 4} 个章节更新`] : []),
			].join("\n")
		: "行序、空行或换行格式有调整";
}

function sections(text: string) {
	const result = new Map<string, Map<string, number>>();
	let title = "";
	let fence = "";
	const headings: { depth: number; title: string }[] = [];
	for (const line of text.split(/\r?\n/)) {
		if (!line.trim()) continue;
		const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
		if (marker && (!fence || marker.startsWith(fence))) fence = fence ? "" : marker;
		const heading = !fence && /^ {0,3}(#{1,6})\s+(.+)$/.exec(line);
		if (heading) {
			const depth = heading[1].length;
			while (headings.length && headings.at(-1)!.depth >= depth) headings.pop();
			headings.push({ depth, title: excerpt(heading[2], 100) });
			title = headings.map((item) => item.title).join(" / ");
		}
		let counts = result.get(title);
		if (!counts) {
			counts = new Map();
			result.set(title, counts);
		}
		counts.set(line, (counts.get(line) ?? 0) + 1);
	}
	return result;
}

// Rollouts can contain tool output, instructions and reasoning. Only user-visible messages are eligible.
async function latestReply(root: string, path: string, since: number) {
	const fallback = { summary: "这一时段暂无可读的公开回复摘录", tasks: [] as string[] };
	const resolved = await realpath(path);
	const inside = relative(await realpath(root), resolved);
	if (inside.startsWith(`..${sep}`) || inside === ".." || isAbsolute(inside) || extname(resolved) !== ".jsonl")
		return fallback;
	const file = await open(resolved, "r");
	try {
		const size = (await file.stat()).size;
		const length = Math.min(size, 512 * 1024);
		const bytes = Buffer.alloc(length);
		const { bytesRead } = await file.read(bytes, 0, length, size - length);
		const lines = bytes.toString("utf8", 0, bytesRead).split("\n");
		if (size > length) lines.shift();
		const evidence = new CodexEvidence();
		let result = fallback;
		for (const line of lines.reverse()) {
			let event: unknown;
			try {
				event = JSON.parse(line);
			} catch {
				continue;
			}
			if (
				!record(event) ||
				typeof event.timestamp !== "string" ||
				!(Date.parse(event.timestamp) >= since) ||
				!record(event.payload)
			)
				continue;
			const p = event.payload;
			let reply: string | undefined;
			let label = "最近回复";
			if (event.type === "event_msg" && p.type === "task_started") break;
			if (event.type === "event_msg" && p.type === "item_completed") evidence.observe(p.item);
			if (result !== fallback) continue;
			if (event.type === "event_msg" && p.type === "task_complete" && typeof p.last_agent_message === "string")
				reply = p.last_agent_message;
			if (
				event.type === "response_item" &&
				p.type === "message" &&
				p.role === "assistant" &&
				(p.phase === "final_answer" || p.phase === "commentary") &&
				Array.isArray(p.content)
			) {
				reply = p.content
					.filter((part: unknown) => record(part) && part.type === "output_text" && typeof part.text === "string")
					.map((part: { text: string }) => part.text)
					.join("\n");
				if (p.phase === "commentary") label = "进度说明";
			}
			if (!reply?.trim()) continue;
			const tasks = reply
				.split(/\r?\n/)
				.filter((s) =>
					/(?:请(?:你|您)?(?:确认|选择|提供|决定|验收)|需要(?:你|您)(?:确认|选择|提供|决定|验收)|please (?:confirm|choose|provide|approve)\b)/i.test(
						s,
					),
				)
				.slice(0, 3)
				.map((s) => excerpt(s, 240));
			result = { summary: `${label}：${excerpt(reply, 640)}`, tasks };
		}
		return { summary: [result.summary, ...evidence.lines()].join("\n"), tasks: result.tasks };
	} finally {
		await file.close();
	}
}

export function codexThreads(root: string, since: number, folders?: readonly string[]) {
	const db = new DatabaseSync(join(root, "state_5.sqlite"), { readOnly: true });
	try {
		// Desktop exports may populate first_user_message without setting has_user_event.
		const columns = new Set(
			db
				.prepare("PRAGMA table_info(threads)")
				.all()
				.map((column) => column.name),
		);
		const userFilter = columns.has("first_user_message")
			? "(has_user_event=1 OR length(first_user_message)>0)"
			: "has_user_event=1";
		const rollout = columns.has("rollout_path") ? "rollout_path" : "NULL AS rollout_path";
		const rows = db
			.prepare(
				`SELECT id,title,cwd,updated_at,${rollout} FROM threads WHERE archived=0 AND ${userFilter} AND updated_at>=? ORDER BY updated_at DESC ${folders ? "" : "LIMIT 100"}`,
			)
			.all(Math.ceil(since / 1000));
		if (!folders) return rows;
		const keys = new Set(folders.map(folderKey));
		return rows.filter((row) => keys.has(folderKey(String(row.cwd)))).slice(0, 20);
	} finally {
		db.close();
	}
}

export async function codexDigest(root: string, since: number, folders?: readonly string[]) {
	const rows = codexThreads(root, since, folders);
	const result = [];
	for (const row of rows) {
		const evidence =
			typeof row.rollout_path === "string"
				? await latestReply(root, row.rollout_path, since).catch((error: unknown) => {
						if (
							error instanceof Error &&
							"code" in error &&
							(error.code === "ENOENT" || error.code === "EACCES" || error.code === "EPERM")
						)
							return { summary: "会话记录暂不可读", tasks: [] };
						throw error;
					})
				: { summary: "会话记录暂不可读", tasks: [] };
		result.push({
			id: String(row.id),
			title: String(row.title) || "未命名会话",
			detail: String(row.cwd),
			updated: Number(row.updated_at) * 1000,
			...evidence,
		});
	}
	return result;
}

export async function brainDigest(
	root: string,
	dataDir: string,
	files: { path: string; updated: number }[],
	since: number,
) {
	const db = new DatabaseSync(join(dataDir, "personal-brain-snapshots.sqlite"));
	try {
		db.exec(
			"CREATE TABLE IF NOT EXISTS notes(path TEXT PRIMARY KEY, updated REAL NOT NULL, body TEXT NOT NULL, summary TEXT NOT NULL)",
		);
		const cached = db.prepare("SELECT updated,summary FROM notes WHERE path=?");
		const previous = db.prepare("SELECT body,summary FROM notes WHERE path=?");
		const save = db.prepare("INSERT OR REPLACE INTO notes VALUES(?,?,?,?)");
		const result = [];
		for (const item of files) {
			const path = join(root, item.path);
			const today = item.updated >= since;
			let summary = "附件已更新，仅记录文件信息";
			let tasks: string[] = [];
			if (/\.(?:md|txt)$/i.test(path)) {
				const saved = cached.get(path);
				if (!today && saved?.updated === item.updated) continue;
				const checked = await realpath(path).catch((error: unknown) => {
					if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
					throw error;
				});
				if (!checked || relative(root, checked).split(sep).includes("..") || isAbsolute(relative(root, checked)))
					continue;
				const file = await open(checked, "r");
				try {
					if ((await file.stat()).size > 512 * 1024) summary = "正文超过 512 KiB，仅记录文件信息";
					else {
						const body = await file.readFile("utf8");
						let fence = "";
						tasks = [];
						for (const line of body.split(/\r?\n/)) {
							const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
							if (marker && (!fence || marker.startsWith(fence))) {
								fence = fence ? "" : marker;
								continue;
							}
							const task = !fence && /^\s*[-*+]\s+\[ \]\s+(.+)/.exec(line);
							if (task) tasks.push(excerpt(task[1], 240));
							if (tasks.length === 8) break;
						}
						const prior = previous.get(path);
						if (prior?.body === body)
							summary =
								saved?.updated === item.updated ? String(prior.summary) : "修改时间已更新，正文与上次记录一致";
						else if (!prior) summary = `首次记录 · 当前内容\n${excerpt(body, 320) || "空文件"}`;
						else summary = changedLines(String(prior.body), body);
						if (prior?.body !== body || saved?.updated !== item.updated)
							save.run(path, item.updated, body, summary);
					}
				} finally {
					await file.close();
				}
			}
			if (today && result.length < 100)
				result.push({ id: item.path, title: item.path, detail: "", updated: item.updated, summary, tasks });
		}
		return result;
	} finally {
		db.close();
	}
}
