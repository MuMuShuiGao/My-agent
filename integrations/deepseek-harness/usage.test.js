import assert from "node:assert/strict";
import { test } from "node:test";
import { todayUsage } from "./usage.js";

const now = new Date(2026, 11, 13, 12).getTime();
const start = new Date(now).setHours(0, 0, 0, 0);
const end = new Date(2026, 11, 14).getTime();
const request = (time, totalTokens) => ({ type: "assistant/message", time, data: { usage: { totalTokens } } });

test("reports this day's model requests and omits inherited events in forks", async () => {
	const parent = [request(start - 1, 77), request(start, 2), request(now, 3)];
	const fork = [...parent, request(now, 5), request(end, 40), request(now, undefined)];
	const sessions = new Map([
		["parent", { events: parent, inheritedEventCount: 0 }],
		["fork", { events: fork, inheritedEventCount: 3 }],
	]);
	const query = {
		listSessions: async () => [{ header: { id: "parent" } }, { header: { id: "fork" } }],
		readSession: async (id) => sessions.get(id),
	};
	assert.deepEqual(await todayUsage(query, now, new AbortController().signal), { start, end, requests: 3, tokens: 10 });
});

test("returns absent statistics when there are no usable session records", async () => {
	assert.equal(await todayUsage({ listSessions: async () => [] }, now, new AbortController().signal), null);
});
