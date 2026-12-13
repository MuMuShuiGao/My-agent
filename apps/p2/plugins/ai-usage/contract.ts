// The account-usage snapshots returned to the owner's Web page.
import { arr, lit, nullable, num, obj, type Static, str, union } from "@earendil-works/pi-schema";
import { method, remote, serverHost } from "@p2/app/v1";

const UsageError = union([lit("sign-in"), lit("unavailable")]);
export type UsageError = Static<typeof UsageError>;

const CodexSnapshot = obj({
	account: nullable(str()),
	observedAt: num(),
	windows: arr(
		obj({
			bucket: str(),
			label: nullable(str()),
			kind: union([lit("primary"), lit("secondary")]),
			remaining: num(),
			minutes: nullable(num()),
			resetsAt: nullable(num()),
		}),
	),
});
export type CodexSnapshot = Static<typeof CodexSnapshot>;

export const CodexUsage = remote("p2.ai-usage-codex", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: { read: method(undefined, obj({ snapshot: nullable(CodexSnapshot), error: nullable(UsageError) })) },
});
