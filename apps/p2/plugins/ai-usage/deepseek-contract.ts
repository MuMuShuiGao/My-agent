// The wallet and optional local session totals that My-agent reads from DeepSeek Harness.
import { arr, int, lit, nullable, obj, type Static, str, union } from "@earendil-works/pi-schema";
import { method, remote, serverHost } from "@p2/app/v1";

const Timestamp = int({ minimum: 0, maximum: 8.64e15 });
const Wallet = obj({
	currency: union([lit("CNY"), lit("USD")]),
	balance: str({ maxLength: 128, pattern: "^[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?$" }),
});
export const HarnessSnapshot = obj({
	version: lit(1),
	kind: lit("ready"),
	observedAt: Timestamp,
	recharge: arr(Wallet),
	bonus: arr(Wallet),
	usage: nullable(
		obj({
			start: Timestamp,
			end: Timestamp,
			requests: int({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
			tokens: int({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
		}),
	),
});

export const HarnessExport = union([HarnessSnapshot, obj({ version: lit(1), kind: lit("sign-in") })]);
const HarnessResult = obj({
	snapshot: nullable(HarnessSnapshot),
	status: union([lit("ready"), lit("sign-in"), lit("waiting"), lit("unavailable"), lit("stale")]),
});
export type HarnessResult = Static<typeof HarnessResult>;

export const HarnessUsage = remote("p2.ai-usage-deepseek-harness", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: { read: method(undefined, HarnessResult) },
});
