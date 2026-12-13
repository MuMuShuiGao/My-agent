// Reads Qoder CN account Credits through the official SDK without submitting a prompt.
import { env } from "node:process";
import {
	accessTokenFromEnv,
	DaemonRpcError,
	DEFAULT_ACCESS_TOKEN_ENV_VAR,
	qodercliAuth,
	startDaemon,
	type UsageInfo,
	type UsageQuotaBucket,
} from "@qodercn-ai/qodercn-agent-sdk";
import type { QoderSnapshot } from "./contract.ts";
import { UsageReadError } from "./refresh.ts";

/** Projects Qoder's account fields, leaving absent quota fields unknown. */
export function qoderSnapshot(usage: UsageInfo, observedAt: number): QoderSnapshot {
	const expires = usage.expiresAt;
	// Qoder's quota payload can report Unix seconds or milliseconds.
	const expiresAt = expires && expires > 0 ? (expires < 1e11 ? expires * 1000 : expires) : null;
	return {
		plan: usage.userType ?? null,
		expiresAt: expiresAt !== null && expiresAt <= 8.64e15 ? expiresAt : null,
		observedAt,
		planCredits: credits(usage.userQuota),
		addOnCredits: credits(usage.addOnQuota),
	};
}

function credits(bucket: UsageQuotaBucket | undefined) {
	return bucket
		? { used: bucket.used ?? null, total: bucket.total ?? null, remaining: bucket.remaining ?? null }
		: null;
}

/** Reads the locally authenticated Qoder CN account, or the account selected by a configured PAT. */
export async function readQoderUsage(): Promise<QoderSnapshot> {
	// The dedicated account daemon has its own stop lifecycle and needs no agent session.
	const daemon = await startDaemon({
		auth: env[DEFAULT_ACCESS_TOKEN_ENV_VAR]?.trim() ? accessTokenFromEnv() : qodercliAuth(),
		pathToQoderCLIExecutable: env.P2_QODER_EXECUTABLE || undefined,
		initializeTimeoutMs: 10_000,
	});
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const timeout = new Promise<never>((_resolve, reject) => {
			timer = setTimeout(() => reject(new UsageReadError("unavailable")), 15_000);
		});
		const usage = await Promise.race([daemon.getUsageInfo(), timeout]);
		if (!usage || (!usage.userType && !usage.userQuota && !usage.addOnQuota && usage.expiresAt === undefined)) {
			throw new UsageReadError("unavailable");
		}
		return qoderSnapshot(usage, Date.now());
	} catch (error) {
		if (
			error instanceof DaemonRpcError &&
			(error.code === "AUTH_FAILED" ||
				error.code === "AUTH_REQUIRED" ||
				error.code === "AUTH_PAYLOAD_REQUIRED" ||
				(error.code === "DAEMON_COMMAND_FAILED" &&
					/\bauth(?:entication)? (?:failed|required)\b/i.test(error.message)))
		) {
			throw new UsageReadError("sign-in");
		}
		throw error;
	} finally {
		clearTimeout(timer);
		await daemon.stop();
	}
}
