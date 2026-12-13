import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { InboxStore } from "../../plugins/personal-dashboard/inbox-store.ts";

test("followups survive reopening, resurface after snooze, and stay done after rescanning", () => {
	const directory = mkdtempSync(join(tmpdir(), "p2-inbox-"));
	const evidence = [{ id: "thread", title: "Project", updated: 100, tasks: ["Confirm the release scope"] }];
	let store = new InboxStore(directory);
	try {
		store.observe("codex", evidence);
		const [followup] = store.list();
		assert.ok(followup);
		store.set(followup.key, "later", Date.now() + 60_000);
		store.close();
		store = new InboxStore(directory);
		assert.equal(store.list()[0]?.status, "later");
		assert.equal(store.set(followup.key, "later", Date.now() - 1)[0]?.status, "open");
		store.set(followup.key, "done", 0);
		store.observe("codex", [{ ...evidence[0]!, updated: 200 }]);
		assert.deepEqual(store.list(), []);
	} finally {
		store.close();
		rmSync(directory, { recursive: true, force: true });
	}
});
