// Web navigation and cards for the owner's provider accounts.
import { BACKGROUND_CONTEXT, contribute, defineFacet, live } from "@p2/app/v1";
import {
	MenuIcon,
	openPage,
	openSidebar,
	SideNavigation,
	Slots,
	useLinkHref,
	useObject,
	useOwner,
	useRoute,
} from "@p2/app/v1/web";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { NavRow, OwnerListPages, type SessionListPageProps } from "../sessions/contract.web.tsx";
import type { UsageError } from "./contract.ts";
import { CodexUsage, type QoderSnapshot, QoderUsage } from "./contract.ts";
import { type HarnessResult, HarnessUsage } from "./deepseek-contract.ts";
import "./style.css";

const PAGE = "ai-usage";
const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
const percent = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });

function UsageLink() {
	const route = useRoute();
	const href = useLinkHref();
	if (!useOwner()) return null;
	return (
		<SideNavigation.Item>
			<NavRow
				selected={route.page === PAGE}
				label="AI 用量"
				marker={null}
				href={href({ page: PAGE, conversation: 1, layers: [] })}
				onActivate={() => openPage(PAGE)}
			/>
		</SideNavigation.Item>
	);
}

function UsagePage({ now }: SessionListPageProps) {
	const [refresh, setRefresh] = useState(0);
	return (
		<div className="list-page">
			<header className="topbar">
				<button type="button" className="icon-button menu sidebar-open" onClick={openSidebar} aria-label="会话菜单">
					<MenuIcon />
				</button>
				<div className="title">
					<h1>AI 用量</h1>
				</div>
				<button type="button" className="button ai-usage-refresh" onClick={() => setRefresh((value) => value + 1)}>
					刷新
				</button>
			</header>
			<div className="scroller list-page-scroller">
				<div className="list-page-body ai-usage-cards">
					<CodexCard refresh={refresh} />
					<QoderCard refresh={refresh} />
					<HarnessCard refresh={refresh} now={now} />
				</div>
			</div>
		</div>
	);
}

function CodexCard({ refresh }: { refresh: number }) {
	const service = live(useObject(CodexUsage, {}));
	const read = useCallback(() => service?.read(BACKGROUND_CONTEXT), [service]);
	const { result, pending, failed } = useUsage(read, refresh);
	const snapshot = result?.snapshot;
	return (
		<UsageCard
			title="Codex"
			account={snapshot?.account}
			observedAt={snapshot?.observedAt}
			pending={pending}
			error={failed ? "unavailable" : result?.error}
			signIn="请在 My-agent 服务所在设备登录用于监控的 ChatGPT 账号。"
		>
			{snapshot?.windows.length === 0 && <p className="empty-note">账号没有返回额度窗口。</p>}
			{snapshot?.windows.map(({ bucket, kind, label, minutes, remaining, resetsAt }) => (
				<div className="ai-usage-row" key={`${bucket}:${kind}`}>
					<div>
						<strong>
							{label || (bucket === "codex" ? "订阅额度" : bucket)} · {windowLabel(minutes, kind)}
						</strong>
						{resetsAt !== null && <small>{date.format(resetsAt)} 重置</small>}
					</div>
					<span>剩余 {percent.format(remaining)}%</span>
				</div>
			))}
		</UsageCard>
	);
}

function windowLabel(minutes: number | null, kind: "primary" | "secondary") {
	if (minutes === null) return kind === "primary" ? "主窗口" : "次窗口";
	if (minutes % 1440 === 0) return `${minutes / 1440} 天`;
	if (minutes % 60 === 0) return `${minutes / 60} 小时`;
	return `${minutes} 分钟`;
}

function QoderCard({ refresh }: { refresh: number }) {
	const service = live(useObject(QoderUsage, {}));
	const read = useCallback(() => service?.read(BACKGROUND_CONTEXT), [service]);
	const { result, pending, failed } = useUsage(read, refresh);
	const snapshot = result?.snapshot;
	return (
		<UsageCard
			title="Qoder CN"
			account={snapshot?.plan}
			observedAt={snapshot?.observedAt}
			pending={pending}
			error={failed ? "unavailable" : result?.error}
			signIn="请在 My-agent 服务所在设备登录 Qoder CN，或配置个人访问令牌。"
		>
			{snapshot && (
				<>
					<CreditRow label="套餐 Credits" bucket={snapshot.planCredits} />
					<CreditRow label="额外 Credits" bucket={snapshot.addOnCredits} />
					<div className="ai-usage-row">
						<strong>套餐到期</strong>
						<span>{snapshot.expiresAt === null ? "未提供" : date.format(snapshot.expiresAt)}</span>
					</div>
				</>
			)}
		</UsageCard>
	);
}

function CreditRow({ label, bucket }: { label: string; bucket: QoderSnapshot["planCredits"] }) {
	return (
		<div className="ai-usage-row">
			<strong>{label}</strong>
			<div>
				{bucket ? (
					<>
						<span>
							{bucket.used === null ? "—" : percent.format(bucket.used)} /{" "}
							{bucket.total === null ? "—" : percent.format(bucket.total)} 已用
						</span>
						{bucket.remaining !== null && <small>剩余 {percent.format(bucket.remaining)}</small>}
					</>
				) : (
					<span>未提供</span>
				)}
			</div>
		</div>
	);
}

function HarnessCard({ refresh, now }: { refresh: number; now: number }) {
	const service = live(useObject(HarnessUsage, {}));
	const read = useCallback(() => service?.read(BACKGROUND_CONTEXT), [service]);
	const { result, pending, failed } = useUsage(read, refresh);
	const snapshot = result?.snapshot;
	const usage = snapshot?.usage;
	const status = failed ? "unavailable" : result?.status;
	return (
		<UsageCard
			title="DeepSeek Harness"
			pending={pending}
			observedAt={snapshot?.observedAt}
			error={status === "unavailable" || status === "sign-in" ? status : null}
			signIn="请在采集余额的设备上登录 DeepSeek Harness。"
		>
			{!pending && status === "waiting" && <output>等待 Harness 用量插件同步。</output>}
			{!pending && status === "stale" && <output>余额暂未更新，显示上次同步的数据。</output>}
			{snapshot && (
				<>
					<WalletRow label="充值余额" wallets={snapshot.recharge} />
					<WalletRow label="赠送余额" wallets={snapshot.bonus} />
					{usage && usage.start <= now && now < usage.end && (
						<div className="ai-usage-row">
							<strong>今日 Harness 会话用量</strong>
							<span>
								{percent.format(usage.tokens)} Tokens · {percent.format(usage.requests)} 次模型调用
							</span>
						</div>
					)}
				</>
			)}
		</UsageCard>
	);
}

function WalletRow({ label, wallets }: { label: string; wallets: NonNullable<HarnessResult["snapshot"]>["recharge"] }) {
	return (
		<div className="ai-usage-row">
			<strong>{label}</strong>
			{wallets.length ? (
				<div className="ai-usage-wallets">
					<ul>
						{wallets.map(({ currency, balance }) => (
							<li key={`${currency}:${balance}`}>
								{displayBalance(balance)} {currency}
							</li>
						))}
					</ul>
				</div>
			) : (
				<span>未提供</span>
			)}
		</div>
	);
}

function displayBalance(balance: string) {
	if (/^[+-]?0(?:\.0+)?e[+-]?\d+$/i.test(balance)) return "0";
	return balance.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function UsageCard({
	title,
	account,
	observedAt,
	pending,
	error,
	signIn,
	children,
}: {
	title: string;
	account?: string | null;
	observedAt?: number;
	pending: boolean;
	error?: UsageError | null;
	signIn: string;
	children: ReactNode;
}) {
	return (
		<section className="ai-usage-card" aria-label={title} aria-busy={pending}>
			<h2>{title}</h2>
			<div className="ai-usage-meta">
				{account && <span>{account}</span>}
				{observedAt !== undefined && (
					<time dateTime={new Date(observedAt).toISOString()}>{date.format(observedAt)} 更新</time>
				)}
			</div>
			{pending && <output>正在刷新…</output>}
			{!pending && error === "sign-in" && <output>{signIn}</output>}
			{!pending && error === "unavailable" && (
				<output>{observedAt === undefined ? "暂时无法读取用量。" : "刷新失败，显示上次数据。"}</output>
			)}
			{children}
		</section>
	);
}

function useUsage<T>(read: () => Promise<T> | undefined, refresh: number) {
	const [result, setResult] = useState<T>();
	const [pending, setPending] = useState(true);
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		let active = true;
		let running = false;
		async function load() {
			if (running) return;
			running = true;
			setPending(true);
			try {
				const next = await read();
				if (active && next !== undefined) {
					setResult(next);
					setFailed(false);
				}
			} catch {
				if (active) setFailed(true);
			} finally {
				running = false;
				if (active) setPending(false);
			}
		}
		const loadWhenVisible = () => {
			if (!document.hidden) void load();
		};
		if (refresh > 0) void load();
		else loadWhenVisible();
		const timer = window.setInterval(loadWhenVisible, 60_000);
		document.addEventListener("visibilitychange", loadWhenVisible);
		return () => {
			active = false;
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", loadWhenVisible);
		};
	}, [read, refresh]);
	return { result, pending, failed };
}

export default defineFacet((host) => {
	contribute(host, "p2.web-ai-usage", (self) => {
		self.contribute(OwnerListPages, { [PAGE]: UsagePage });
		self.contribute(Slots, { "sidebar-start:ai-usage": UsageLink });
	});
});
