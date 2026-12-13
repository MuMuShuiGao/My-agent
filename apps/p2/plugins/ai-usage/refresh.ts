// Coalesces simultaneous reads and keeps the last successful account snapshot through transient failures.
import type { UsageError } from "./contract.ts";

export type UsageResult<T> = { snapshot: T | null; error: UsageError | null };

export class UsageReadError extends Error {
	readonly kind: UsageError;

	constructor(kind: UsageError) {
		super(kind);
		this.kind = kind;
	}
}

export function usageReader<T>(load: () => Promise<T>) {
	let result: UsageResult<T> = { snapshot: null, error: null };
	let readAfter = 0;
	let inFlight: Promise<UsageResult<T>> | undefined;
	return async () => {
		if (inFlight) return inFlight;
		if (Date.now() < readAfter) return result;
		inFlight = (async () => {
			try {
				result = { snapshot: await load(), error: null };
			} catch (error) {
				// Provider errors can contain account information. Only the monitor's status crosses the wire.
				const kind = error instanceof UsageReadError ? error.kind : "unavailable";
				result = { snapshot: kind === "sign-in" ? null : result.snapshot, error: kind };
			} finally {
				readAfter = Date.now() + 5_000;
				inFlight = undefined;
			}
			return result;
		})();
		return inFlight;
	};
}
