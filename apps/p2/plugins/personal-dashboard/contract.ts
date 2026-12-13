// Owner-only workspace notes and read-only sources for the personal workbench.
import { arr, num, obj, str, union } from "@earendil-works/pi-schema";
import { literal, local, method, remote, serverHost } from "@p2/app/v1";

export const Brief = obj({ goal: str({ maxLength: 4000 }), note: str({ maxLength: 1024 }) });
export const BrainActivity = remote("p2.personal-brain-activity", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: {
		changed: method(obj({ since: num() }), arr(obj({ path: str(), updated: num() }))),
	},
});
const Folder = str({ minLength: 1, maxLength: 4096 });
const Digest = arr(obj({ id: str(), title: str(), detail: str(), updated: num(), summary: str(), tasks: arr(str()) }));
export const TodayDigest = remote("p2.personal-today-digest", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: {
		codex: method(obj({ since: num() }), Digest),
		brain: method(obj({ since: num() }), Digest),
	},
});
const FollowupStatus = union([literal("open"), literal("later"), literal("done")]);
const Followup = obj({
	key: str(),
	source: union([literal("codex"), literal("brain")]),
	id: str(),
	title: str(),
	task: str(),
	updated: num(),
	status: FollowupStatus,
	until: num(),
});
export const ProjectUpdates = remote("p2.personal-project-updates", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: {
		codex: method(obj({ folders: arr(Folder) }), Digest),
		brain: method(obj({ note: str({ maxLength: 1024 }) }), Digest),
	},
});
export const TodayInbox = remote("p2.personal-today-inbox", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: {
		list: method(undefined, arr(Followup)),
		set: method(obj({ key: str(), status: FollowupStatus, until: num() }), arr(Followup)),
	},
});
const briefMethods = {
	brief: method(obj({ folder: Folder }), Brief),
	save: method(obj({ folder: Folder, brief: Brief })),
};
export const BriefStore = local("p2.personal-brief-store", { version: 1, params: {}, members: briefMethods });
export const Desk = remote("p2.personal-desk", {
	version: 1,
	params: {},
	hostAddress: serverHost,
	methods: {
		...briefMethods,
		recent: method(undefined, arr(obj({ id: str(), title: str(), folder: str(), updated: num() }))),
		readNote: method(obj({ note: str({ minLength: 1, maxLength: 1024 }) }), obj({ text: str() })),
	},
});
