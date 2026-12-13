// Reads subscription windows over the Codex App Server's JSONL transport.
import { spawn } from "node:child_process";
import { env } from "node:process";
import { createInterface } from "node:readline";
import { compile, map, nullable, num, obj, opt, str, unknown as unknownSchema } from "@earendil-works/pi-schema";
import type { CodexSnapshot } from "./contract.ts";
import { UsageReadError } from "./refresh.ts";

const Window = obj(
	{
		usedPercent: num({ minimum: 0 }),
		windowDurationMins: opt(nullable(num({ minimum: 1 }))),
		resetsAt: opt(nullable(num({ minimum: 0, maximum: 8.64e12 }))),
	},
	{ open: true },
);
const Bucket = obj(
	{
		limitId: opt(nullable(str())),
		limitName: opt(nullable(str())),
		primary: opt(nullable(Window)),
		secondary: opt(nullable(Window)),
	},
	{ open: true },
);

const accountReply = compile(
	obj(
		{
			account: nullable(obj({ type: str(), email: opt(str()) }, { open: true })),
		},
		{ open: true },
	),
);
const limitsReply = compile(
	obj(
		{
			rateLimits: opt(nullable(Bucket)),
			rateLimitsByLimitId: opt(nullable(map(Bucket))),
		},
		{ open: true },
	),
);

/** Converts documented rate-limit buckets to individually labeled quota windows. */
export function codexSnapshot(account: string | null, reply: unknown, observedAt: number): CodexSnapshot {
	if (!limitsReply.check(reply)) throw new UsageReadError("unavailable");
	const buckets = Object.entries(reply.rateLimitsByLimitId ?? {});
	if (buckets.length === 0 && reply.rateLimits) buckets.push([reply.rateLimits.limitId ?? "codex", reply.rateLimits]);
	const windows: CodexSnapshot["windows"] = [];
	for (const [bucket, limits] of buckets) {
		for (const kind of ["primary", "secondary"] as const) {
			const window = limits[kind];
			if (!window) continue;
			windows.push({
				bucket,
				label: limits.limitName ?? null,
				kind,
				remaining: Math.max(0, 100 - window.usedPercent),
				minutes: window.windowDurationMins ?? null,
				resetsAt: window.resetsAt == null ? null : window.resetsAt * 1000,
			});
		}
	}
	return { account, observedAt, windows };
}

const response = compile(obj({ id: num(), result: opt(unknownSchema()) }, { open: true }));

/** Queries the account already signed in on the host, without opening a thread or sending a turn. */
export async function readCodexUsage(): Promise<CodexSnapshot> {
	const process = spawn(env.P2_CODEX_EXECUTABLE || "codex", ["app-server"], {
		stdio: ["pipe", "pipe", "ignore"],
		windowsHide: true,
	});
	const lines = createInterface({ input: process.stdout });
	let timer: ReturnType<typeof setTimeout> | undefined;
	return new Promise<CodexSnapshot>((resolve, reject) => {
		const fail = () => reject(new UsageReadError("unavailable"));
		timer = setTimeout(fail, 15_000);
		let account: string | null = null;
		let expected = 0;
		const send = (message: object) => process.stdin.write(`${JSON.stringify(message)}\n`);
		process.once("error", fail);
		process.stdin.on("error", fail);
		lines.once("close", fail);
		lines.on("line", (line) => {
			try {
				const message: unknown = JSON.parse(line);
				if (!response.check(message) || message.id !== expected) return;
				if (message.result === undefined) return fail();
				switch (expected++) {
					case 0:
						send({ method: "initialized" });
						send({ id: 1, method: "account/read", params: { refreshToken: false } });
						break;
					case 1:
						if (!accountReply.check(message.result)) return fail();
						if (message.result.account?.type !== "chatgpt") return reject(new UsageReadError("sign-in"));
						account = message.result.account.email ?? null;
						send({ id: 2, method: "account/rateLimits/read" });
						break;
					case 2:
						resolve(codexSnapshot(account, message.result, Date.now()));
				}
			} catch {
				fail();
			}
		});
		send({ id: 0, method: "initialize", params: { clientInfo: { name: "my-agent", version: "1.0.0" } } });
	}).finally(() => {
		clearTimeout(timer);
		lines.close();
		process.kill();
	});
}
