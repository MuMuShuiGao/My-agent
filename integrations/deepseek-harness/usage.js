// Folds the current local day from Harness's live-preferred session logs.
export async function todayUsage(query, now, signal) {
	const start = new Date(now).setHours(0, 0, 0, 0);
	const end = new Date(start).setDate(new Date(start).getDate() + 1);
	let requests = 0;
	let tokens = 0;
	const seen = new Set();
	for (const { header } of await query.listSessions(signal)) {
		signal.throwIfAborted();
		if (seen.has(header.id)) continue;
		seen.add(header.id);
		const log = await query.readSession(header.id);
		// Forked sessions carry a copy of earlier events. Count those in their original sessions only.
		const startIndex = log.inheritedEventCount ?? 0;
		for (let i = startIndex; i < log.events.length; i++) {
			const event = log.events[i];
			if (event.type !== "assistant/message" || event.time < start || event.time >= end) continue;
			const usage = event.data.usage;
			if (!usage || !Number.isSafeInteger(usage.totalTokens) || usage.totalTokens < 0) continue;
			requests++;
			tokens += usage.totalTokens;
		}
	}
	return requests > 0 ? { start, end, requests, tokens } : null;
}
