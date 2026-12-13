import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BACKGROUND_CONTEXT } from "@p2/app/v1";
import { HarnessUsage } from "../../plugins/ai-usage/deepseek-contract.ts";
import { Browser, browserTests } from "./browser.ts";
import { startFixture } from "./helpers.ts";

test("owner can open and refresh all AI usage cards in the Web sidebar", { skip: !browserTests }, async (t) => {
	const directory = await mkdtemp(join(tmpdir(), "p2-web-ai-usage-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	const file = join(directory, "harness.json");
	const absent = join(directory, "no-provider-executable");
	for (const [key, value] of Object.entries({
		P2_DEEPSEEK_SNAPSHOT: file,
		P2_CODEX_EXECUTABLE: absent,
		P2_QODER_EXECUTABLE: absent,
	})) {
		const previous = process.env[key];
		process.env[key] = value;
		t.after(() => {
			if (previous === undefined) delete process.env[key];
			else process.env[key] = previous;
		});
	}
	const snapshot = {
		version: 1,
		kind: "ready",
		observedAt: Date.now(),
		recharge: [{ currency: "CNY", balance: "12.34" }],
		bonus: [{ currency: "CNY", balance: "7.00" }],
		usage: { start: Date.now() - 3_600_000, end: Date.now() + 3_600_000, requests: 4, tokens: 1_234 },
	};
	await writeFile(file, JSON.stringify(snapshot));
	const fixture = await startFixture({ web: true });
	t.after(() => fixture.close());
	const usage = fixture.browser().hold(HarnessUsage, {}, BACKGROUND_CONTEXT);
	assert.deepEqual(await usage.read(BACKGROUND_CONTEXT), { status: "ready", snapshot });
	const browser = await Browser.start();
	t.after(() => browser.close());
	await browser.signIn(fixture.owner);
	await browser.metrics(390, 844);
	await browser.open(`http://127.0.0.1:${fixture.server.port}/new`);
	await browser.click(".topbar .sidebar-open");
	const link = `[...document.querySelectorAll('a')].find((element) => element.textContent?.trim() === 'AI 用量')`;
	await browser.wait(link);
	await browser.evaluate(`${link}.click()`);
	const harness = `document.querySelector('section[aria-label="DeepSeek Harness"]')`;
	await browser.wait(`${harness}?.textContent.includes('12.34')`);
	assert.deepEqual(
		await browser.evaluate(`[...document.querySelectorAll('.ai-usage-card h2')].map(node => node.textContent)`),
		["Codex", "Qoder CN", "DeepSeek Harness"],
	);
	assert.match(await browser.evaluate<string>(`${harness}.textContent`), /1,234.*4/);
	await writeFile(file, JSON.stringify({ version: 1, kind: "sign-in" }));
	await browser.click(".ai-usage-refresh");
	await browser.wait(`${harness}?.textContent.includes('登录 DeepSeek Harness')`);
	assert.doesNotMatch(await browser.evaluate<string>(`${harness}.textContent`), /12\.34/);
});
