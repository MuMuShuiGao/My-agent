// Serves account usage to the owner without exposing provider credentials.
import { defineFacet, forbidden, isOwner } from "@p2/app/v1";
import { readCodexUsage } from "./codex.ts";
import { CodexUsage } from "./contract.ts";
import { usageReader } from "./refresh.ts";

export default defineFacet((host) => {
	const read = usageReader(readCodexUsage);
	host.serve(CodexUsage, (_params, principal) => {
		if (!isOwner(principal)) throw forbidden("AI usage is private to the owner");
		return { read };
	});
});
