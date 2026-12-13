// 保存已发现的跟进事项，让它们跨天保留，并记住用户的处理决定。
import { createHash } from "node:crypto";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

type Source = "codex" | "brain";
type Status = "open" | "later" | "done";

export class InboxStore {
	readonly #db: DatabaseSync;

	constructor(dataDir: string) {
		this.#db = new DatabaseSync(join(dataDir, "personal-inbox.sqlite"));
		this.#db.exec(`CREATE TABLE IF NOT EXISTS followups(
			key TEXT PRIMARY KEY, source TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL,
			task TEXT NOT NULL, updated REAL NOT NULL, status TEXT NOT NULL DEFAULT 'open',
			until_at REAL NOT NULL DEFAULT 0
		)`);
	}

	observe(source: Source, rows: readonly { id: string; title: string; updated: number; tasks: string[] }[]) {
		const insert = this.#db.prepare(`INSERT INTO followups(key,source,id,title,task,updated)
			VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET title=excluded.title
			WHERE followups.title<>excluded.title`);
		this.#db.exec("BEGIN");
		try {
			for (const row of rows) {
				for (const task of row.tasks) {
					const key = createHash("sha256")
						.update(JSON.stringify([source, row.id, task]))
						.digest("hex");
					insert.run(key, source, row.id, row.title, task, row.updated);
				}
			}
			this.#db.exec("COMMIT");
		} catch (error) {
			this.#db.exec("ROLLBACK");
			throw error;
		}
	}

	list() {
		const now = Date.now();
		return this.#db
			.prepare("SELECT * FROM followups WHERE status <> 'done' ORDER BY updated DESC,key")
			.all()
			.map((row) => ({
				key: String(row.key),
				id: String(row.id),
				title: String(row.title),
				task: String(row.task),
				updated: Number(row.updated),
				source: row.source === "codex" ? ("codex" as const) : ("brain" as const),
				status: row.status === "later" && Number(row.until_at) > now ? ("later" as const) : ("open" as const),
				until: Number(row.until_at),
			}));
	}

	set(key: string, status: Status, until: number) {
		this.#db
			.prepare("UPDATE followups SET status=?,until_at=? WHERE key=?")
			.run(status, status === "later" ? until : 0, key);
		return this.list();
	}

	close() {
		this.#db.close();
	}
}
