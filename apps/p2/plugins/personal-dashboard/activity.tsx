// Today's two local sources refresh independently while the dashboard is visible.
import { BACKGROUND_CONTEXT, live } from "@p2/app/v1";
import { useObject } from "@p2/app/v1/web";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BrainNote } from "./brain-note.tsx";
import { TodayDigest } from "./contract.ts";
import { Inbox } from "./inbox.tsx";

type Entry = { id: string; title: string; detail: string; summary: string; tasks: string[]; updated: number };

function useActivity(read: (since: number) => Promise<Entry[]> | undefined) {
	const [rows, setRows] = useState<Entry[]>();
	const [error, setError] = useState(false);
	useEffect(() => {
		let active = true;
		let busy = false;
		async function refresh() {
			if (busy || document.hidden) return;
			busy = true;
			try {
				const data = await read(new Date().setHours(0, 0, 0, 0));
				if (active && data) {
					setRows(data);
					setError(false);
				}
			} catch {
				if (active) setError(true);
			} finally {
				busy = false;
			}
		}
		void refresh();
		const timer = window.setInterval(refresh, 15_000);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			active = false;
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, [read]);
	return { rows, error };
}

function ActivityList({
	title,
	source,
	activity,
}: {
	title: string;
	source: "brain" | "codex";
	activity: ReturnType<typeof useActivity>;
}) {
	const { rows, error } = activity;
	const [expanded, expand] = useState(false);
	return (
		<section aria-label={title}>
			<h2 className="today-section-title">
				{title}
				{rows && <small>{rows.length} 条</small>}
			</h2>
			{error && <output>读取失败，将自动重试。{rows && "下方为上次读取的记录。"}</output>}
			{!error && !rows?.length && <p className="empty-note">{rows ? "今天暂无更新" : "正在读取…"}</p>}
			{(expanded ? rows : rows?.slice(0, 5))?.map((row) => (
				<div className="today-source-row" key={row.id}>
					<div>
						<strong className="today-entry-title">
							{source === "codex" ? (
								<a href={`codex://threads/${encodeURIComponent(row.id)}`}>{row.title}</a>
							) : (
								row.title
							)}
						</strong>
						{row.detail && <small>{row.detail}</small>}
						{row.summary.length > 150 || row.summary.split("\n").length > 4 ? (
							<details className="today-excerpt">
								<summary>
									<span>{row.summary.replace(/\s+/g, " ").slice(0, 100)}…</span>
									<small className="today-expand-label">展开摘录</small>
									<small className="today-close-label">收起摘录</small>
								</summary>
								<p className="today-evidence">{row.summary}</p>
							</details>
						) : (
							<p className="today-evidence">{row.summary}</p>
						)}
						{source === "brain" && row.id.toLowerCase().endsWith(".md") && <BrainNote path={row.id} />}
					</div>
					<time dateTime={new Date(row.updated).toISOString()}>
						{new Date(row.updated).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
					</time>
				</div>
			))}
			{rows && rows.length > 5 && (
				<button type="button" className="button" aria-expanded={expanded} onClick={() => expand(!expanded)}>
					{expanded ? "收起" : `查看全部 ${rows.length} 条`}
				</button>
			)}
		</section>
	);
}

export function TodayActivity({ onOpen }: { onOpen: (id: string) => void }) {
	const digest = live(useObject(TodayDigest, {}));
	const codex = useActivity(useCallback((since: number) => digest?.codex({ since }, BACKGROUND_CONTEXT), [digest]));
	const brain = useActivity(useCallback((since: number) => digest?.brain({ since }, BACKGROUND_CONTEXT), [digest]));
	const revision = useMemo(() => [codex.rows, brain.rows], [codex.rows, brain.rows]);
	return (
		<>
			<Inbox revision={revision} sourceError={codex.error || brain.error} onOpen={onOpen} />
			<div className="today-columns today-sources">
				<ActivityList title="Codex 会话进展" source="codex" activity={codex} />
				<ActivityList title="Brain 资料更新" source="brain" activity={brain} />
			</div>
		</>
	);
}
