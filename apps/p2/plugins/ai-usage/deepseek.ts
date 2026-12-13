// Reads the local, credential-free file written by the DeepSeek Harness plugin.
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { env } from "node:process";
import { compile } from "@earendil-works/pi-schema";
import { HarnessExport, type HarnessResult } from "./deepseek-contract.ts";

const checkExport = compile(HarnessExport).check;

/** Reads a Harness export, retaining its observation time even when the producer has stopped. */
export async function readHarnessUsage(
	file = env.P2_DEEPSEEK_SNAPSHOT || join(env.DSH_HOME || join(homedir(), ".dsh"), "my-agent-usage.json"),
	now = Date.now(),
): Promise<HarnessResult> {
	try {
		const handle = await open(file, "r");
		try {
			// Only the small exporter document belongs at this filesystem boundary.
			const stat = await handle.stat();
			if (!stat.isFile() || stat.size > 64 * 1024) return { snapshot: null, status: "unavailable" };
			const value: unknown = JSON.parse(await handle.readFile("utf8"));
			if (!checkExport(value)) return { snapshot: null, status: "unavailable" };
			if (value.kind === "sign-in") return { snapshot: null, status: "sign-in" };
			if (value.observedAt > now + 60_000) return { snapshot: null, status: "unavailable" };
			return { snapshot: value, status: now - value.observedAt > 180_000 ? "stale" : "ready" };
		} finally {
			await handle.close();
		}
	} catch (error) {
		// A missing file is normal until the Harness plugin publishes its first snapshot.
		const missing = error instanceof Error && "code" in error && error.code === "ENOENT";
		return { snapshot: null, status: missing ? "waiting" : "unavailable" };
	}
}
