// Stores project briefs in p2 and reads only Codex thread metadata and the selected Brain note.
import { open, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { defineDocument, defineFacet, forbidden, isOwner } from "@p2/app/v1";
import { Server } from "@p2/app/v1/server";
import { BrainActivity, Brief, BriefStore, Desk, ProjectUpdates, TodayDigest, TodayInbox } from "./contract.ts";
import { brainDigest, codexDigest, codexThreads } from "./evidence.ts";
import { InboxStore } from "./inbox-store.ts";

function withInbox<T>(dataDir: string, run: (inbox: InboxStore) => T): T {
	const inbox = new InboxStore(dataDir);
	try {
		return run(inbox);
	} finally {
		inbox.close();
	}
}

function codexRoot() {
	return process.env.P2_CODEX_DIR ?? process.env.CODEX_HOME ?? join(homedir(), ".codex");
}

function brainRoot() {
	return process.env.P2_BRAIN_DIR ?? (process.platform === "win32" ? "D:/Brain" : join(homedir(), "Brain"));
}

async function changedFiles(since: number) {
	const root = brainRoot();
	const pending = [root];
	const files: { path: string; updated: number }[] = [];
	while (pending.length) {
		const dir = pending.pop()!;
		try {
			for (const entry of await readdir(dir, { withFileTypes: true })) {
				if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue;
				const path = join(dir, entry.name);
				if (entry.isDirectory()) pending.push(path);
				else if (entry.isFile()) {
					const info = await stat(path).catch((error: unknown) => {
						if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
						throw error;
					});
					if (info && info.mtimeMs >= since)
						files.push({ path: relative(root, path).split(sep).join("/"), updated: info.mtimeMs });
				}
			}
		} catch (error) {
			// A subdirectory may disappear during a scan. A missing vault must remain visible as an error.
			if (dir === root || !(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
		}
	}
	return files.sort((a, b) => b.updated - a.updated || a.path.localeCompare(b.path));
}

const Notes = defineDocument("p2.personal-briefs", {
	version: 1,
	schema: Brief,
	keyed: true,
	initial: () => ({ goal: "", note: "" }),
	persist: true,
	checkpointWhen: () => true,
});

export default defineFacet((host) => {
	host.serve(ProjectUpdates, (_params, principal, self) => {
		if (!isOwner(principal)) throw forbidden("the personal desk is the owner's");
		const server = self.get(Server, {});
		return {
			codex: ({ folders }) => codexDigest(codexRoot(), 0, folders),
			brain: async ({ note }) => {
				if (!note) return [];
				const root = await realpath(brainRoot());
				const file = await realpath(resolve(root, note));
				const path = relative(root, file);
				if (
					isAbsolute(path) ||
					path === ".." ||
					path.startsWith(`..${sep}`) ||
					extname(file).toLowerCase() !== ".md"
				)
					throw new Error("请选择 Brain 目录内的 Markdown 文件");
				const info = await stat(file);
				if (!info.isFile()) throw new Error("请选择 Brain 目录内的 Markdown 文件");
				return brainDigest(
					root,
					server.info.value.dataDir,
					[{ path: path.split(sep).join("/"), updated: info.mtimeMs }],
					0,
				);
			},
		};
	});
	host.serve(TodayDigest, (_params, principal, self) => {
		if (!isOwner(principal)) throw forbidden("the personal desk is the owner's");
		const server = self.get(Server, {});
		return {
			codex: async ({ since }) => {
				const rows = await codexDigest(codexRoot(), since);
				withInbox(server.info.value.dataDir, (inbox) => inbox.observe("codex", rows));
				return rows;
			},
			brain: async ({ since }) => {
				const dataDir = server.info.value.dataDir;
				const rows = await brainDigest(await realpath(brainRoot()), dataDir, await changedFiles(0), since);
				withInbox(dataDir, (inbox) => inbox.observe("brain", rows));
				return rows;
			},
		};
	});
	host.serve(TodayInbox, (_params, principal, self) => {
		if (!isOwner(principal)) throw forbidden("the personal desk is the owner's");
		const server = self.get(Server, {});
		return {
			list: async () => withInbox(server.info.value.dataDir, (inbox) => inbox.list()),
			set: async ({ key, status, until }) =>
				withInbox(server.info.value.dataDir, (inbox) => inbox.set(key, status, until)),
		};
	});
	host.serve(BrainActivity, (_params, principal) => {
		if (!isOwner(principal)) throw forbidden("the personal desk is the owner's");
		return { changed: async ({ since }) => (await changedFiles(since)).slice(0, 100) };
	});
	host.serve(BriefStore, (_params, self) => {
		const notes = self.document(Notes);
		return {
			brief: async ({ folder }, ctx) => (await notes.get(folder, ctx)) ?? { goal: "", note: "" },
			save: async ({ folder, brief }, ctx) => {
				await notes.change(
					folder,
					(draft) => {
						draft.goal = brief.goal;
						draft.note = brief.note;
					},
					ctx,
				);
				return null;
			},
		};
	});
	host.serve(Desk, (_params, principal, self) => {
		if (!isOwner(principal)) throw forbidden("the personal desk is the owner's");
		const store = self.get(BriefStore, {});
		return {
			brief: (args, ctx) => store.brief(args, ctx),
			save: (args, ctx) => store.save(args, ctx),
			recent: async () => {
				return codexThreads(codexRoot(), 0).map((row) => ({
					id: String(row.id),
					title: String(row.title),
					folder: String(row.cwd).replace(/^\\\\\?\\/, ""),
					updated: Number(row.updated_at) * 1000,
				}));
			},
			readNote: async ({ note }) => {
				const root = await realpath(brainRoot());
				const path = await realpath(resolve(root, note));
				const rel = relative(root, path);
				if (isAbsolute(rel) || rel === ".." || rel.startsWith(`..${sep}`) || extname(path).toLowerCase() !== ".md")
					throw new Error("请选择 Brain 目录内的 Markdown 文件");
				const file = await open(path, "r");
				try {
					const stat = await file.stat();
					if (!stat.isFile() || stat.size > 512 * 1024) throw new Error("仅支持 512 KiB 以内的 Markdown 文件");
					return { text: await file.readFile("utf8") };
				} finally {
					await file.close();
				}
			},
		};
	});
});
