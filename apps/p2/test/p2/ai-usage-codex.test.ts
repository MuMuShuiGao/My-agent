import assert from "node:assert/strict";
import { test } from "node:test";
import { codexSnapshot } from "../../plugins/ai-usage/codex.ts";

test("Codex displays each metered bucket once and keeps separate reset times", () => {
	const primary = { usedPercent: 82.5, windowDurationMins: 300, resetsAt: 1_800_000_000 };
	const secondary = { usedPercent: 102, windowDurationMins: 10_080 };
	const codex = { limitId: "codex", primary, secondary, planType: "plus" };
	const limits = codexSnapshot(
		"example@example.test",
		{
			rateLimits: codex,
			rateLimitsByLimitId: {
				codex,
				other: { limitName: "Other", primary: { usedPercent: 0, windowDurationMins: null } },
			},
		},
		123,
	);
	assert.deepEqual(limits.windows, [
		{ bucket: "codex", label: null, kind: "primary", remaining: 17.5, minutes: 300, resetsAt: 1_800_000_000_000 },
		{ bucket: "codex", label: null, kind: "secondary", remaining: 0, minutes: 10_080, resetsAt: null },
		{ bucket: "other", label: "Other", kind: "primary", remaining: 100, minutes: null, resetsAt: null },
	]);
});

test("Codex accepts the single-bucket reply and refuses broken provider data", () => {
	assert.equal(codexSnapshot(null, { rateLimits: { primary: { usedPercent: 7 } } }, 123).windows[0]?.remaining, 93);
	assert.throws(() => codexSnapshot(null, { rateLimits: { primary: { usedPercent: "0" } } }, 123), /unavailable/);
});
