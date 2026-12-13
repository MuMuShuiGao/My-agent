// The owner's Today dashboard, built from the sessions already visible to the sidebar.
import { BACKGROUND_CONTEXT, contribute, defineFacet, live } from "@p2/app/v1";
import {
	ErrorToast,
	MenuIcon,
	openPage,
	openSidebar,
	SideNavigation,
	Slot,
	Slots,
	useComposerState,
	useLinkHref,
	useObject,
	useOwner,
	useRoute,
} from "@p2/app/v1/web";
import { useCallback, useState } from "react";
import { FAMILIAR_TITLE, Familiar } from "../familiar/contract.ts";
import { NavRow, OwnerListPages, type SessionListPageProps, type SidebarRow } from "../sessions/contract.web.tsx";
import "./style.css";
import { TodayActivity } from "./activity.tsx";
import { ProjectDesk } from "./projects.tsx";

const PAGE = "today";

function TodayLink() {
	const route = useRoute();
	const href = useLinkHref();
	if (!useOwner()) return null;
	return (
		<SideNavigation.Item>
			<NavRow
				selected={route.page === PAGE}
				label="今日"
				marker={null}
				href={href({ page: PAGE, conversation: 1, layers: [] })}
				onActivate={() => openPage(PAGE)}
			/>
		</SideNavigation.Item>
	);
}

const groups = { attention: "需要你处理", running: "进行中", recent: "今日有更新" };
type Item = { row: SidebarRow; status: string; detail?: string };

function Today({ rows, now, connected, loading, onOpen, failureOf }: SessionListPageProps) {
	const familiar = live(useObject(Familiar, {}));
	const { fail } = useComposerState();
	const [opening, setOpening] = useState(false);
	const [selected, select] = useState<string>();
	const revealDetail = useCallback((section: HTMLElement | null) => {
		section?.scrollIntoView({ block: "nearest" });
	}, []);
	const buckets: Record<keyof typeof groups, Item[]> = { attention: [], running: [], recent: [] };
	const midnight = new Date(now).setHours(0, 0, 0, 0);
	let current: Item | undefined;
	for (const row of rows.filter((row) => row.archivedAt === null).sort((a, b) => b.updatedAt - a.updatedAt)) {
		const failure = failureOf(row);
		let group: keyof typeof groups;
		let item: Item;
		if (failure || row.worker.unread) {
			group = "attention";
			item = { row, status: failure ? "执行失败" : "有新回复", detail: failure };
		} else if (row.worker.busy.length || row.operation) {
			group = "running";
			item = { row, status: row.operation?.label ?? "执行中" };
		} else if (row.updatedAt >= midnight) {
			group = "recent";
			item = { row, status: "已更新" };
		} else continue;
		buckets[group].push(item);
		if (row.id === selected) current = item;
	}
	const ask = async () => {
		if (!familiar || opening) return;
		setOpening(true);
		try {
			const { id } = await familiar.open(BACKGROUND_CONTEXT);
			onOpen(id);
		} catch (error) {
			fail(error);
		} finally {
			setOpening(false);
		}
	};
	return (
		<div className="list-page today-page">
			<header className="topbar">
				<button type="button" className="icon-button menu sidebar-open" onClick={openSidebar} aria-label="会话菜单">
					<MenuIcon />
					<Slot name="menu-badge" />
				</button>
				<div className="title">
					<h1>今日</h1>
					<p className="list-page-subtitle">
						{new Date(now).toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" })}
					</p>
				</div>
				<button type="button" className="button" onClick={() => openPage("personal-projects")}>
					项目工作区
				</button>
				<button type="button" className="button" disabled={!connected || !familiar || opening} onClick={ask}>
					{FAMILIAR_TITLE}
				</button>
			</header>
			<ErrorToast />
			<div className="today-content">
				{!connected && <output>连接已断开，等待同步…</output>}
				<TodayActivity onOpen={onOpen} />
				{loading ? (
					<output>正在读取会话…</output>
				) : (
					<div className="today-columns">
						<div>
							<h2 className="today-section-title">p2 会话</h2>
							{!Object.values(buckets).some((items) => items.length) && (
								<p className="empty-note">今天暂无会话动态</p>
							)}
							{Object.entries(buckets)
								.filter(([, items]) => items.length)
								.map(([key, items]) => (
									<section key={key}>
										<h3>{groups[key as keyof typeof groups]}</h3>
										{items.map(({ row, status }) => (
											<button
												type="button"
												className="today-row"
												key={row.id}
												aria-pressed={current?.row.id === row.id}
												onClick={() => select(row.id)}
											>
												<span>{row.title || "未命名会话"}</span>
												<small>{status}</small>
											</button>
										))}
									</section>
								))}
						</div>
						{current && (
							<section key={current.row.id} ref={revealDetail} className="today-detail" aria-label="事项详情">
								<h2>{current.row.title || "未命名会话"}</h2>
								<p>{current.status}</p>
								{current.detail && <p>{current.detail}</p>}
								<dl>
									<dt>工作目录</dt>
									<dd>{current.row.cwd}</dd>
									<dt>最近更新</dt>
									<dd>{new Date(current.row.updatedAt).toLocaleString("zh-CN")}</dd>
								</dl>
								<button
									type="button"
									className="button"
									onClick={() => onOpen(current.row.id, current.row.main)}
								>
									打开会话
								</button>
							</section>
						)}
					</div>
				)}
			</div>
		</div>
	);
}

export default defineFacet((host) => {
	contribute(host, "p2.web-personal-dashboard", (self) => {
		self.contribute(OwnerListPages, { [PAGE]: Today, "personal-projects": ProjectDesk });
		self.contribute(Slots, { "sidebar-start:today": TodayLink });
	});
});
