// A protocol-only Qoder CLI fixture. No credentials, model calls or real sessions.
import { createInterface } from "node:readline";

const lines = createInterface({ input: process.stdin });
lines.on("line", (line) => {
	const { request_id, request } = JSON.parse(line);
	let result;
	switch (request.type) {
		case "daemon.initialize":
			result = {
				daemon_protocol_version: 2,
				daemon_version: "fixture",
				capabilities: ["multi_session_v2", "daemon_queries_v1"],
			};
			break;
		case "daemon.get_usage_info":
			result = {
				usage: {
					userType: "fixture-pro",
					expiresAt: 1_800_000_000,
					userQuota: { used: 80, total: 500, remaining: 420 },
					addOnQuota: { used: 6, total: 90, remaining: 84 },
				},
				session: { total_credits: 0, model_usage: {} },
			};
			break;
		case "daemon.shutdown":
			result = {};
			lines.close();
			process.stdin.pause();
			break;
		default:
			throw new Error("Unexpected request to the usage-only Qoder fixture");
	}
	process.stdout.write(
		`${JSON.stringify({ type: "control_response", response: { subtype: "success", request_id, response: result } })}\n`,
	);
});
