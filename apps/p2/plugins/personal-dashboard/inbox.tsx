// 在「今日」处理跨天保留的跟进事项。
import { BACKGROUND_CONTEXT as ctx, live } from "@p2/app/v1";
import { useComposerState, useObject } from "@p2/app/v1/web";
import { useEffect, useState } from "react";
import { Familiar } from "../familiar/contract.ts";
import { Desk, TodayInbox } from "./contract.ts";

type Item = {
	key: string;
	source: "codex" | "brain";
	id: string;
	title: string;
	task: string;
	status: "open" | "later" | "done";
	until: number;
};

export function Inbox({
	revision,
	sourceError,
	onOpen,
}: {
	revision: unknown;
	sourceError: boolean;
	onOpen: (id: string) => void;
}) {
	const inbox = live(useObject(TodayInbox, {}));
	const familiar = live(useObject(Familiar, {}));
	const desk = live(useObject(Desk, {}));
	const { setDraft, fail } = useComposerState();
	const [items, setItems] = useState<Item[]>();
	const [readError, setReadError] = useState(false);
	const [busy, setBusy] = useState(false);
	const [allTasks, showAllTasks] = useState(false);
	const [note, setNote] = useState<{ key: string; text: string }>();
	// 每次来源扫描后重新读取收件箱，获取服务端已保存的事项。
	// biome-ignore lint/correctness/useExhaustiveDependencies: revisions request a new snapshot.
	useEffect(() => {
		if (busy) return;
		let current = true;
		void inbox?.list(ctx).then(
			(rows) => {
				if (!current) return;
				setItems(rows);
				setReadError(false);
			},
			() => {
				if (current) setReadError(true);
			},
		);
		return () => {
			current = false;
		};
	}, [inbox, revision, busy]);
	const open = items?.filter((item) => item.status === "open") ?? [];
	const later = items?.filter((item) => item.status === "later") ?? [];
	const act = async (item: Item, action: "done" | "later" | "open" | "ask" | "note") => {
		if (busy) return;
		setBusy(true);
		try {
			if (action === "ask") {
				if (!familiar) return;
				const { id } = await familiar.open(ctx);
				onOpen(id);
				const prompt = `请协助处理这项待跟进事项\n${item.task}\n来源：${item.title}（${item.id}）`;
				setDraft((draft) => (draft ? `${draft}\n\n${prompt}` : prompt));
			} else if (action === "note") {
				if (note?.key === item.key) setNote(undefined);
				else if (desk) setNote({ key: item.key, text: (await desk.readNote({ note: item.id }, ctx)).text });
			} else if (inbox) {
				const until = action === "later" ? new Date().setHours(24, 0, 0, 0) : 0;
				setItems(await inbox.set({ key: item.key, status: action, until }, ctx));
			}
		} catch (error) {
			fail(error);
		} finally {
			setBusy(false);
		}
	};
	const render = (item: Item) => (
		<li key={item.key}>
			<strong>{item.task}</strong>
			<small>
				{item.source === "codex" ? (
					<a href={`codex://threads/${encodeURIComponent(item.id)}`}>Codex · {item.title}</a>
				) : (
					`Brain · ${item.title}`
				)}
			</small>
			<div className="personal-actions">
				{item.source === "brain" && item.id.toLowerCase().endsWith(".md") && (
					<button className="button" type="button" disabled={busy || !desk} onClick={() => act(item, "note")}>
						{note?.key === item.key ? "收起原文" : "查看原文"}
					</button>
				)}
				<button className="button" type="button" disabled={busy || !familiar} onClick={() => act(item, "ask")}>
					交给 Ask Pi
				</button>
				{item.status === "later" ? (
					<button className="button" type="button" disabled={busy} onClick={() => act(item, "open")}>
						提前恢复
					</button>
				) : (
					<button className="button" type="button" disabled={busy} onClick={() => act(item, "later")}>
						明天再看
					</button>
				)}
				<button className="button" type="button" disabled={busy} onClick={() => act(item, "done")}>
					标记完成
				</button>
			</div>
			{note?.key === item.key && <pre className="today-evidence">{note.text}</pre>}
		</li>
	);
	return (
		<section className="today-followups" aria-label="待跟进">
			<h2 className="today-section-title">待跟进{open.length > 0 && <small>{open.length} 项</small>}</h2>
			{(readError || sourceError) && <output>部分数据读取失败，待跟进清单可能不完整。</output>}
			{open.length ? (
				<ul className="today-task-list">{(allTasks ? open : open.slice(0, 3)).map(render)}</ul>
			) : (
				!readError && <p className="empty-note">{items ? "暂无待跟进事项" : "正在读取收件箱…"}</p>
			)}
			{open.length > 3 && (
				<button className="button" type="button" aria-expanded={allTasks} onClick={() => showAllTasks(!allTasks)}>
					{allTasks ? "收起清单" : `查看其余 ${open.length - 3} 项`}
				</button>
			)}
			{later.length > 0 && (
				<details>
					<summary>稍后处理（{later.length} 项）</summary>
					<ul className="today-task-list">{later.map(render)}</ul>
				</details>
			)}
		</section>
	);
}
