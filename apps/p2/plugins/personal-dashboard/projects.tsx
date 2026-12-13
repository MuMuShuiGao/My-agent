// The owner's project workspace groups local activity by working directory.
import { BACKGROUND_CONTEXT as ctx, live } from "@p2/app/v1";
import { ErrorToast, MenuIcon, openSidebar, useComposerState, useObject, useReadable } from "@p2/app/v1/web";
import { useEffect, useMemo, useState } from "react";
import { Familiar } from "../familiar/contract.ts";
import { Projects } from "../projects/contract.ts";
import type { SessionListPageProps } from "../sessions/contract.web.tsx";
import { Desk } from "./contract.ts";
import { folderKey } from "./paths.ts";
import { ProjectOverview } from "./project-overview.tsx";

type Thread = { id: string; title: string; folder: string; updated: number };
export function ProjectDesk({ rows, onOpen }: SessionListPageProps) {
	const desk = live(useObject(Desk, {}));
	const projects = useObject(Projects, {});
	const catalog = useReadable(projects?.projects);
	const members = useReadable(projects?.sessions);
	const [threads, setThreads] = useState<Thread[]>([]);
	const [refresh, setRefresh] = useState(0);
	const [source, setSource] = useState("正在读取 Codex…");
	const [choice, choose] = useState("");
	// biome-ignore lint/correctness/useExhaustiveDependencies: refresh requests a new snapshot.
	useEffect(() => {
		if (!desk) return;
		let active = true;
		setSource("正在读取 Codex…");
		void desk.recent(ctx).then(
			(items) => {
				if (active) {
					setThreads(items);
					setSource("");
				}
			},
			(error) => {
				if (active) setSource(String(error));
			},
		);
		return () => {
			active = false;
		};
	}, [desk, refresh]);
	const folders = new Map<string, string>();
	for (const project of catalog ?? [])
		for (const place of project.places) if (!place.env) folders.set(folderKey(place.path), place.path);
	for (const item of threads) folders.set(folderKey(item.folder), item.folder);
	for (const row of rows) if (!row.env && row.archivedAt === null) folders.set(folderKey(row.cwd), row.cwd);
	const folder = folders.get(choice) || folders.values().next().value;
	const key = folder ? folderKey(folder) : "";
	const project = catalog?.find((p) => p.places.some((place) => !place.env && folderKey(place.path) === key));
	return (
		<div className="list-page">
			<header className="topbar">
				<button type="button" className="icon-button menu sidebar-open" onClick={openSidebar} aria-label="会话菜单">
					<MenuIcon />
				</button>
				<div className="title">
					<h1>项目工作区</h1>
				</div>
				<button className="button" type="button" onClick={() => setRefresh((n) => n + 1)}>
					刷新活动
				</button>
			</header>
			<ErrorToast />
			<div className="today-content personal-project">
				<label>
					项目目录
					<select value={key} onChange={(e) => choose(e.target.value)}>
						{[...folders].map(([id, path]) => (
							<option key={id} value={id}>
								{path}
							</option>
						))}
					</select>
				</label>
				{source && <output>{source}</output>}
				{folder && (
					<>
						<ProjectBrief key={key} folder={folder} project={project} refresh={refresh} onOpen={onOpen} />
						<h2>p2 会话</h2>
						{rows
							.filter(
								(row) =>
									row.archivedAt === null &&
									(project && members?.[row.id]
										? members[row.id] === project.name
										: !row.env && folderKey(row.cwd) === key),
							)
							.map((row) => (
								<button
									type="button"
									className="today-row"
									key={row.id}
									onClick={() => onOpen(row.id, row.main)}
								>
									{row.title || "未命名会话"}
								</button>
							))}
					</>
				)}
			</div>
		</div>
	);
}

function ProjectBrief({
	folder,
	project,
	refresh,
	onOpen,
}: {
	folder: string;
	project: { name: string; places: readonly { path: string; env?: string | null }[] } | undefined;
	refresh: number;
	onOpen: SessionListPageProps["onOpen"];
}) {
	const desk = live(useObject(Desk, {}));
	const familiar = live(useObject(Familiar, {}));
	const { setDraft, fail } = useComposerState();
	const [brief, setBrief] = useState<{ goal: string; note: string }>();
	const [savedNote, setSavedNote] = useState("");
	const [preview, setPreview] = useState("");
	const [saved, setSaved] = useState(false);
	const [busy, setBusy] = useState(false);
	const key = folderKey(folder);
	const projectFolders = useMemo(
		() => project?.places.filter((place) => !place.env).map((place) => place.path) ?? [folder],
		[folder, project],
	);
	useEffect(() => {
		if (!desk) return;
		let active = true;
		void desk.brief({ folder: key }, ctx).then((value) => {
			if (active) {
				setBrief((previous) => previous ?? value);
				setSavedNote(value.note);
			}
		}, fail);
		return () => {
			active = false;
		};
	}, [desk, key, fail]);
	if (!brief) return <output>正在读取项目目标…</output>;
	const act = async (action: "save" | "read" | "ask") => {
		if (!desk || busy) return;
		setBusy(true);
		try {
			if (action === "save") {
				await desk.save({ folder: key, brief }, ctx);
				setSavedNote(brief.note);
				setSaved(true);
			} else if (action === "read") setPreview((await desk.readNote({ note: brief.note }, ctx)).text);
			else if (familiar) {
				const { id } = await familiar.open(ctx);
				const context = [
					`项目目录：${folder}`,
					brief.goal && `目标：${brief.goal}`,
					brief.note && `Brain 原文：${brief.note}`,
				]
					.filter(Boolean)
					.join("\n");
				onOpen(id);
				setDraft((old) => (old ? `${old}\n\n${context}` : context));
			}
		} catch (error) {
			fail(error);
		} finally {
			setBusy(false);
		}
	};
	return (
		<section>
			<ProjectOverview title={project?.name ?? folder} folders={projectFolders} note={savedNote} refresh={refresh} />
			<fieldset disabled={busy || !desk}>
				<label>
					当前目标
					<textarea
						value={brief.goal}
						maxLength={4000}
						onChange={(e) => {
							setBrief({ ...brief, goal: e.target.value });
							setSaved(false);
						}}
					/>
				</label>
				<label>
					Brain 文档路径
					<input
						value={brief.note}
						placeholder="例如 wiki/项目范围.md"
						maxLength={1024}
						onChange={(e) => {
							setBrief({ ...brief, note: e.target.value });
							setPreview("");
							setSaved(false);
						}}
					/>
				</label>
				<div className="personal-actions">
					<button type="button" className="button" onClick={() => act("save")}>
						{saved ? "已保存" : "保存"}
					</button>
					<button type="button" className="button" disabled={!brief.note} onClick={() => act("read")}>
						阅读原文
					</button>
					<button type="button" className="button" disabled={!familiar} onClick={() => act("ask")}>
						带入 Ask Pi 草稿
					</button>
				</div>
			</fieldset>
			{preview && <pre>{preview}</pre>}
		</section>
	);
}
