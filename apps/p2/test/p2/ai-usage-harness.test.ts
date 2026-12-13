import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readHarnessUsage } from "../../plugins/ai-usage/deepseek.ts";

test("Harness wallet snapshots retain decimal precision and become stale when Harness stops syncing", async () => {
	const directory = await mkdtemp(join(tmpdir(), "p2-harness-usage-"));
	try {
		const file = join(directory, "usage.json");
		assert.deepEqual(await readHarnessUsage(file, 500_000), { snapshot: null, status: "waiting" });
		const snapshot = {
			version: 1,
			kind: "ready",
			observedAt: 100_000,
			recharge: [{ currency: "CNY", balance: "0E-16" }],
			bonus: [{ currency: "CNY", balance: "2.3456789012345678" }],
			usage: { start: 0, end: 86_400_000, requests: 2, tokens: 15 },
		};
		await writeFile(file, JSON.stringify(snapshot));
		assert.deepEqual(await readHarnessUsage(file, 200_000), { snapshot, status: "ready" });
		assert.deepEqual(await readHarnessUsage(file, 500_000), { snapshot, status: "stale" });
		await writeFile(file, JSON.stringify({ version: 1, kind: "sign-in" }));
		assert.deepEqual(await readHarnessUsage(file, 500_000), { snapshot: null, status: "sign-in" });
		await writeFile(file, JSON.stringify({ ...snapshot, credentials: "never valid in a snapshot" }));
		assert.deepEqual(await readHarnessUsage(file, 500_000), { snapshot: null, status: "unavailable" });
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
});
