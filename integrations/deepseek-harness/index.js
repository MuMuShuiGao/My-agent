// Exports a small usage snapshot from the signed-in Harness host for My-agent to read locally.
import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { todayUsage } from "./usage.js";

export const name = "my-agent-harness-usage";
export const inject = ["deepseekAccount", "sessionQuery"];

export function apply(ctx) {
	const file = process.env.P2_DEEPSEEK_SNAPSHOT || join(process.env.DSH_HOME || join(homedir(), ".dsh"), "my-agent-usage.json");
	const logger = ctx.logger(name);
	const interval = 60_000;
	const controller = new AbortController();
	let timer;
	let running = false;
	let generation = 0;

	async function refresh() {
		if (running || controller.signal.aborted) return;
		running = true;
		const started = generation;
		try {
			const account = ctx.deepseekAccount;
			const state = await account.getState();
			if (state.status === "signed-out") {
				if (!controller.signal.aborted) await writeSnapshot(file, { version: 1, kind: "sign-in" });
				return;
			}
			const now = Date.now();
			const balance = await account.getBalance({
				version: process.env.DSH_CLIENT_VERSION || "0.2.1",
				locale: Intl.DateTimeFormat().resolvedOptions().locale,
				timezoneOffsetSeconds: -new Date(now).getTimezoneOffset() * 60,
			});
			if (balance?.status !== "ready") {
				logger.warn("Could not update the DeepSeek wallet snapshot");
				return;
			}
			let usage = null;
			try {
				usage = await todayUsage(ctx.sessionQuery, now, controller.signal);
			} catch {
				// The wallet remains available when the optional local statistics cannot be collected.
				if (!controller.signal.aborted) logger.warn("Could not summarize today's Harness model usage");
			}
			if (controller.signal.aborted || started !== generation) return;
			const wallet = ({ currency, balance }) => ({ currency, balance });
			await writeSnapshot(file, {
				version: 1, kind: "ready", observedAt: now,
				recharge: balance.value.map(wallet), bonus: balance.bonusWallets.map(wallet), usage,
			});
		} catch {
			if (!controller.signal.aborted) logger.warn("Could not write the My-agent usage snapshot");
		} finally {
			running = false;
			if (!controller.signal.aborted) timer = setTimeout(refresh, started === generation ? interval : 0);
		}
	}

	ctx.effect(() => {
		void refresh();
		return () => {
			controller.abort();
			clearTimeout(timer);
		};
	});
	ctx.on("deepseek-account/signed-out", () => {
		generation++;
		clearTimeout(timer);
		void refresh();
	});
}

async function writeSnapshot(file, snapshot) {
	const temp = `${file}.${randomUUID()}.tmp`;
	await mkdir(dirname(file), { recursive: true });
	try {
		await writeFile(temp, JSON.stringify(snapshot), { mode: 0o600, flag: "wx" });
		await rename(temp, file);
	} finally {
		await rm(temp, { force: true });
	}
}
