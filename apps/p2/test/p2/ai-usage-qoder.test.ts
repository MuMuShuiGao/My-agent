import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { qoderSnapshot, readQoderUsage } from "../../plugins/ai-usage/qoder.ts";

test("Qoder keeps the plan and add-on credits separate and preserves zero usage", () => {
	assert.deepEqual(
		qoderSnapshot(
			{
				userType: "pro",
				expiresAt: 1_800_000_000,
				userQuota: { used: 0, total: 500, remaining: 500 },
				addOnQuota: { used: 5, total: 15 },
				session: { total_credits: 900, model_usage: {} },
			},
			123,
		),
		{
			plan: "pro",
			expiresAt: 1_800_000_000_000,
			observedAt: 123,
			planCredits: { used: 0, total: 500, remaining: 500 },
			addOnCredits: { used: 5, total: 15, remaining: null },
		},
	);
});

test("Qoder preserves missing account fields and accepts expiry in milliseconds", () => {
	assert.deepEqual(qoderSnapshot({ expiresAt: 1_800_000_000_000 }, 123), {
		plan: null,
		expiresAt: 1_800_000_000_000,
		observedAt: 123,
		planCredits: null,
		addOnCredits: null,
	});
	assert.equal(qoderSnapshot({}, 123).expiresAt, null);
});

test("Qoder reads account Credits over the SDK daemon protocol and stops without opening a session", async (t) => {
	const settings = {
		P2_QODER_EXECUTABLE: fileURLToPath(new URL("../fixtures/qoder-usage-cli.mjs", import.meta.url)),
		QODERCN_PERSONAL_ACCESS_TOKEN: "",
	};
	for (const [key, value] of Object.entries(settings)) {
		const previous = process.env[key];
		process.env[key] = value;
		t.after(() => {
			if (previous === undefined) delete process.env[key];
			else process.env[key] = previous;
		});
	}
	const data = await readQoderUsage();
	assert.equal(data.plan, "fixture-pro");
	assert.equal(data.expiresAt, 1_800_000_000_000);
	assert.deepEqual(data.planCredits, { used: 80, total: 500, remaining: 420 });
	assert.deepEqual(data.addOnCredits, { used: 6, total: 90, remaining: 84 });
});
