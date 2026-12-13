// Owner-only workspace notes and read-only sources for the personal workbench.
import { arr, num, obj, str } from "@earendil-works/pi-schema";
import { local, method, remote, serverHost } from "@p2/app/v1";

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
