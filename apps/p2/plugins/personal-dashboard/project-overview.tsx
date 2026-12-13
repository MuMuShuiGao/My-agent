// 项目概览只汇总绑定目录与已保存的 Brain 文档。
import { BACKGROUND_CONTEXT as ctx, live } from "@p2/app/v1";
import { useObject } from "@p2/app/v1/web";
import { useEffect, useState } from "react";
import { ProjectUpdates, TodayInbox } from "./contract.ts";

type Update = { id: string; title: string; summary: string; updated: number };
type Followup = { key: string; source: "brain" | "codex"; id: string; task: string; status: string };
type Result<T> = { kind: "ready"; rows: T[] } | { kind: "error" };

export function ProjectOverview({
	title,
	folders,
	note,
	refresh,
}: {
	title: string;
	folders: string[];
	note: string;
	refresh: number;
}) {
	const updates = live(useObject(ProjectUpdates, {}));
	const inbox = live(useObject(TodayInbox, {}));
	const [codex, setCodex] = useState<Result<Update>>();
	const [brain, setBrain] = useState<Result<Update>>();
	const [followups, setFollowups] = useState<Result<Followup>>();
	// biome-ignore lint/correctness/useExhaustiveDependencies: the refresh action requests a new snapshot.
	useEffect(() => {
		let active = true;
		void updates?.codex({ folders }, ctx).then(
			(rows) => {
				if (active) setCodex({ kind: "ready", rows });
			},
			() => {
				if (active) setCodex({ kind: "error" });
			},
		);
		return () => {
			active = false;
		};
	}, [updates, folders, refresh]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the refresh action requests a new snapshot.
	useEffect(() => {
		let active = true;
		setBrain(undefined);
		void updates?.brain({ note }, ctx).then(
			(rows) => {
				if (active) setBrain({ kind: "ready", rows });
			},
			() => {
				if (active) setBrain({ kind: "error" });
			},
		);
		return () => {
			active = false;
		};
	}, [updates, note, refresh]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the refresh action requests a new snapshot.
	useEffect(() => {
		let active = true;
		void inbox?.list(ctx).then(
			(rows) => {
				if (active) setFollowups({ kind: "ready", rows });
			},
			() => {
				if (active) setFollowups({ kind: "error" });
			},
		);
		return () => {
			active = false;
		};
	}, [inbox, refresh]);
	const codexRows = codex?.kind === "ready" ? codex.rows : [];
	const ids = new Set(codexRows.map((row) => row.id));
	const brainRow = brain?.kind === "ready" ? brain.rows[0] : undefined;
	const tasks =
		followups?.kind === "ready"
			? followups.rows.filter((row) => (row.source === "codex" ? ids.has(row.id) : row.id === brainRow?.id))
			: [];
	return (
		<section className="project-overview" aria-label="项目概览">
			<h2>{title}</h2>
			<h3>待跟进</h3>
			{followups?.kind === "error" && <output>无法读取待跟进事项</output>}
			{tasks.length ? (
				<ul>
					{tasks.map((item) => (
						<li key={item.key}>
							{item.task}
							{item.status === "later" && "（稍后处理）"}
						</li>
					))}
				</ul>
			) : (
				<p className="empty-note">{followups ? "该项目暂无待跟进事项" : "正在读取待跟进事项…"}</p>
			)}
			<h3>Brain 决策文档</h3>
			{note ? (
				brainRow ? (
					<div>
						<strong>{brainRow.title}</strong>
						<p className="today-evidence">{brainRow.summary}</p>
					</div>
				) : (
					<output>{brain?.kind === "error" ? "无法读取关联文档，请检查路径" : "正在读取文档…"}</output>
				)
			) : (
				<p className="empty-note">保存 Brain 文档路径后，概览会显示最近的内容改动。</p>
			)}
			<h3>Codex 最近进展</h3>
			{codexRows.length ? (
				codexRows.map((item) => (
					<div className="today-source-row" key={item.id}>
						<div>
							<a href={`codex://threads/${encodeURIComponent(item.id)}`}>{item.title}</a>
							<p className="today-evidence">{item.summary}</p>
						</div>
						<time dateTime={new Date(item.updated).toISOString()}>
							{new Date(item.updated).toLocaleDateString("zh-CN")}
						</time>
					</div>
				))
			) : (
				<p className="empty-note">
					{codex?.kind === "error" ? "无法读取 Codex 进展" : codex ? "该项目暂无 Codex 记录" : "正在读取 Codex…"}
				</p>
			)}
		</section>
	);
}
