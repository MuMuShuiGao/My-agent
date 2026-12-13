// The Familiar in the owner's page (plugins/familiar/web.tsx), named "Ask Pi": home and its row above the sidebar's "New
// session" open its session (made on first use), which no rollup lists; an archived one stays archived until the row is
// used.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT } from "@p2/app/v1";
import { Familiar } from "../../plugins/familiar/contract.ts";
import { Models } from "../../plugins/models/contract.ts";
import { SESSIONS_OWNER, Sessions } from "../../plugins/sessions/contract.ts";
import { Browser, browserTests } from "./browser.ts";
import { type Fixture, holdWith, startFixture, until } from "./helpers.ts";

describe("the Familiar as home", { skip: !browserTests }, () => {
	let fixture: Fixture;
	let browser: Browser;
	const oldCodex = process.env.P2_CODEX_DIR;
	const oldBrain = process.env.P2_BRAIN_DIR;
	before(async () => {
		fixture = await startFixture({ web: true });
		process.env.P2_BRAIN_DIR = join(fixture.workspace, "Brain");
		mkdirSync(process.env.P2_BRAIN_DIR);
		process.env.P2_CODEX_DIR = fixture.workspace;
		writeFileSync(join(process.env.P2_BRAIN_DIR, "brief.md"), "# 发布范围\nExample project scope");
		const db = new DatabaseSync(join(fixture.workspace, "state_5.sqlite"));
		try {
			db.exec(
				"CREATE TABLE threads(id TEXT,title TEXT,cwd TEXT,updated_at INTEGER,archived INTEGER,has_user_event INTEGER,rollout_path TEXT,first_user_message TEXT)",
			);
			const rollout = join(fixture.workspace, "test-thread.jsonl");
			const timestamp = new Date().toISOString();
			const events = [
				{ type: "task_started" },
				{
					type: "item_completed",
					item: { type: "FileChange", status: "completed", changes: { "index.ts": { type: "add" } } },
				},
				{
					type: "item_completed",
					item: { type: "CommandExecution", status: "completed", command: ["npm", "run", "check"], exit_code: 0 },
				},
				{ type: "task_complete", last_agent_message: "已完成目录索引。请确认发布范围。" },
			];
			writeFileSync(
				rollout,
				events.map((payload) => JSON.stringify({ type: "event_msg", timestamp, payload })).join("\n"),
			);
			db.prepare("INSERT INTO threads VALUES(?,?,?,10,0,0,?,'Start the project')").run(
				"test-thread",
				"Project task",
				fixture.workspace,
				rollout,
			);
		} finally {
			db.close();
		}
		await fixture
			.browser()
			.hold(Models, {}, BACKGROUND_CONTEXT)
			.setDefault({ provider: "faux", modelId: "faux-1", thinkingLevel: "off" }, BACKGROUND_CONTEXT);
		browser = await Browser.start();
		await browser.signIn(fixture.owner);
	});
	after(async () => {
		if (oldCodex === undefined) delete process.env.P2_CODEX_DIR;
		else process.env.P2_CODEX_DIR = oldCodex;
		if (oldBrain === undefined) delete process.env.P2_BRAIN_DIR;
		else process.env.P2_BRAIN_DIR = oldBrain;
		await browser?.close();
		await fixture?.close();
	});

	it("is home and the sidebar's first row, made on first use, and leaves the rollups", async () => {
		const owner = fixture.browser();
		const sessions = await holdWith(owner, Sessions, {}, ...SESSIONS_OWNER);
		const ordinary = await sessions.create({ cwd: fixture.workspace, title: "Ordinary" }, BACKGROUND_CONTEXT);
		await browser.metrics(1280, 900);
		// Home makes the Familiar and shows its session, as "Ask Pi".
		await browser.open(`http://127.0.0.1:${fixture.server.port}/`);
		const familiar = await holdWith(owner, Familiar, {});
		const id = await until(familiar.session, (value) => typeof value === "string");
		await browser.wait(`location.pathname.startsWith('/s/${id}')`);
		assert.equal(
			(await until(sessions.sessions, (rows) => rows?.some((row) => row.id === id)))?.find((row) => row.id === id)
				?.title,
			"Ask Pi",
		);
		// The list starts with its row (the Pi logo as its icon), selected while it shows, then "New session"; the header's
		// logo is only a logo.
		await browser.wait(
			`document.querySelector('.sidebar-start .nav-row.selected:has(.nav-marker .pi-logo) > .familiar-entry.active')`,
		);
		assert.deepEqual(
			await browser.evaluate<string[]>(
				`[...document.querySelectorAll('.sidebar-start .nav-label')].map((label) => label.textContent)`,
			),
			["Ask Pi", "今日", "New session"],
		);
		assert.ok(await browser.evaluate<boolean>(`document.querySelector('.drawer-top .brand > .pi-logo') !== null`));
		// No rollup lists it.
		await browser.wait(
			`[...new Set([...document.querySelectorAll('.sidebar-nav .session-main .session-title')].map(e=>e.textContent))].join()==='Ordinary'`,
		);
		if (process.env.P2_SCREENSHOT) {
			const { data } = (await browser.call("Page.captureScreenshot", { format: "png" })) as { data: string };
			writeFileSync(process.env.P2_SCREENSHOT, Buffer.from(data, "base64"));
		}
		await browser.click('.drawer a[href="/list/today"]');
		await browser.wait("document.querySelector('.today-sources')?.textContent.includes('brief.md')");
		assert.equal(await browser.evaluate("document.querySelector('.today-sources a') === null"), true);
		const activityDb = new DatabaseSync(join(fixture.workspace, "state_5.sqlite"));
		try {
			activityDb.exec("UPDATE threads SET updated_at=unixepoch()");
		} finally {
			activityDb.close();
		}
		writeFileSync(join(fixture.workspace, "Brain", "new-note.md"), "New note");
		writeFileSync(
			join(fixture.workspace, "Brain", "brief.md"),
			"# 发布范围\nUpdated project scope\n- [ ] Review the launch plan",
		);
		await browser.wait(
			"document.querySelector('.today-sources a')?.textContent === 'Project task' && document.querySelector('.today-sources')?.textContent.includes('new-note.md')",
		);
		await browser.wait(
			"document.querySelector('.today-followups')?.textContent.includes('请确认发布范围') && document.querySelector('.today-followups')?.textContent.includes('Review the launch plan')",
		);
		await browser.wait(
			"document.querySelector('.today-sources')?.textContent.includes('移除 Example project scope') && document.querySelector('.today-sources')?.textContent.includes('新增 Updated project scope')",
		);
		await browser.wait(
			"document.querySelector('.today-sources')?.textContent.includes('文件 · 新增 index.ts') && document.querySelector('.today-sources')?.textContent.includes('验证 · npm run check 通过') && document.querySelector('.today-sources section:last-child')?.textContent.includes('发布范围')",
		);
		await browser.click(
			".today-sources section:last-child .today-source-row:has(.today-excerpt) .today-brain-note button",
		);
		await browser.wait(
			"document.querySelector('.today-brain-note pre')?.textContent.includes('Updated project scope')",
		);
		const reopenDb = new DatabaseSync(join(fixture.workspace, "state_5.sqlite"));
		try {
			reopenDb.exec("UPDATE threads SET updated_at=10");
		} finally {
			reopenDb.close();
		}
		const todayUrl = `http://127.0.0.1:${fixture.server.port}/list/today`;
		await browser.open(todayUrl);
		const codexTask = ".today-task-list li:has(a[href='codex://threads/test-thread'])";
		await browser.wait(
			`document.querySelector(${JSON.stringify(codexTask)}) && document.querySelector('.today-sources section')?.textContent.includes('今天暂无更新')`,
		);
		await browser.click(`${codexTask} button:last-child`);
		await browser.wait(`!document.querySelector(${JSON.stringify(codexTask)})`);
		await browser.open(todayUrl);
		await browser.wait("document.querySelector('.today-followups')?.textContent.includes('Review the launch plan')");
		assert.equal(await browser.evaluate(`document.querySelector(${JSON.stringify(codexTask)}) === null`), true);
		await browser.wait("document.querySelector('.today-row')?.textContent.includes('Ordinary')");
		await browser.click(".today-row");
		await browser.wait("document.querySelector('.today-detail h2')?.textContent === 'Ordinary'");
		await browser.click(".today-detail button");
		await browser.wait(`location.pathname.startsWith('/s/${ordinary.id}')`);
		await browser.evaluate("history.back()");
		await browser.wait("location.pathname === '/list/today' && document.querySelector('.today-page')");
		await browser.open(`http://127.0.0.1:${fixture.server.port}/list/today`);
		await browser.click(".today-page .topbar .button");
		await browser.wait("location.pathname === '/list/personal-projects'");
		await browser.wait("document.querySelector('a[href=\"codex://threads/test-thread\"]')");
		await browser.wait("document.querySelector('.project-overview')?.textContent.includes('已完成目录索引')");
		await browser.click(".personal-project input");
		await browser.call("Input.insertText", { text: "brief.md" });
		await browser.click(".personal-actions button:nth-child(2)");
		await browser.wait(
			"document.querySelector('.personal-project pre')?.textContent.includes('Updated project scope')",
		);
		await browser.click(".personal-project textarea");
		await browser.call("Input.insertText", { text: "Verify the project brief" });
		await browser.click(".personal-actions button");
		await browser.wait("document.querySelector('.personal-actions button')?.textContent === '已保存'");
		await browser.wait(
			"document.querySelector('.project-overview')?.textContent.includes('新增 Updated project scope') && document.querySelector('.project-overview li')?.textContent === 'Review the launch plan'",
		);
		await browser.open(`http://127.0.0.1:${fixture.server.port}/list/personal-projects`);
		await browser.wait("document.querySelector('.personal-project textarea')?.value === 'Verify the project brief'");
		await browser.wait(
			"document.querySelector('.project-overview')?.textContent.includes('新增 Updated project scope') && document.querySelector('.project-overview')?.textContent.includes('文件 · 新增 index.ts')",
		);
		await browser.evaluate(
			"document.querySelector('.personal-project .personal-actions button:last-child').scrollIntoView({block:'center'})",
		);
		await browser.click(".personal-actions button:last-child");
		await browser.wait(`location.pathname.startsWith('/s/${id}')`);
		await browser.wait("document.querySelector('.draft-editor')?.textContent.includes('Verify the project brief')");
		// "New session" opens the new-session screen at /new; its row returns.
		await browser.click(".new-session");
		await browser.wait(
			`location.pathname === '/new' && document.querySelector('.nav-row.selected > .new-session') && !document.querySelector('.familiar-entry.active')`,
		);
		await browser.click(".familiar-entry");
		await browser.wait(
			`location.pathname.startsWith('/s/${id}') && document.querySelector('.familiar-entry.active')`,
		);
		// Archived, home leaves it archived and shows the new-session screen; its row restores it.
		await sessions.archive({ id: String(id) }, BACKGROUND_CONTEXT);
		await browser.open(`http://127.0.0.1:${fixture.server.port}/`);
		await browser.wait(`location.pathname === '/new'`);
		await browser.click(".familiar-entry");
		await browser.wait(`location.pathname.startsWith('/s/${id}')`);
		await until(sessions.sessions, (rows) => rows?.find((row) => row.id === id)?.archivedAt === null);
		familiar.release();
		sessions.release();
	});
});
