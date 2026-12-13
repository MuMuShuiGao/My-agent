// Serves account usage to the owner without exposing provider credentials.
import { defineFacet, forbidden, isOwner } from "@p2/app/v1";
import { readCodexUsage } from "./codex.ts";
import { CodexUsage, QoderUsage } from "./contract.ts";
import { readHarnessUsage } from "./deepseek.ts";
import { HarnessUsage } from "./deepseek-contract.ts";
import { readQoderUsage } from "./qoder.ts";
import { usageReader } from "./refresh.ts";

export default defineFacet((host) => {
	const codex = usageReader(readCodexUsage);
	const qoder = usageReader(readQoderUsage);
	host.serve(CodexUsage, (_params, principal) => {
		if (!isOwner(principal)) throw forbidden("AI usage is private to the owner");
		return { read: codex };
	});
	host.serve(QoderUsage, (_params, principal) => {
		if (!isOwner(principal)) throw forbidden("AI usage is private to the owner");
		return { read: qoder };
	});
	host.serve(HarnessUsage, (_params, principal) => {
		if (!isOwner(principal)) throw forbidden("AI usage is private to the owner");
		return { read: async () => readHarnessUsage() };
	});
});
