import {
	useDeferredValue,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import openArticle from "../host/openArticle";
import { getDirection, getStrings } from "../i18n";
import type NewsStore from "../news/NewsStore";
import type { TopicArticle } from "../news/types";
import ArticleList from "./ArticleList";
import PullToRefresh from "./PullToRefresh";
import Skeleton from "./Skeleton";
import { FailureRow, UpdatedRow } from "./StatusRow";
import Toolbar from "./Toolbar";
import TopicTabs, { type Tab } from "./TopicTabs";

interface AppProps {
	store: NewsStore;
	onOpenSettings: () => void;
	onVisible: () => void;
}

export default function App({ store, onOpenSettings, onVisible }: AppProps) {
	const state = useSyncExternalStore(store.subscribe, store.getState);
	const [selectedTab, setSelectedTab] = useState<Tab>("all");
	const [query, setQuery] = useState<string | null>(null);
	const [now, setNow] = useState(Date.now);
	const searchText = useDeferredValue(query?.trim().toLowerCase() ?? "");
	const rootRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const scrollTopRef = useRef(0);
	const strings = getStrings();

	const tabs: Tab[] = [
		"all",
		...(state.saved.length ? (["saved"] as const) : []),
		...(state.topics.length > 1 ? state.topics : []),
	];
	const tab = tabs.includes(selectedTab) ? selectedTab : "all";
	const tabArticles = getArticles();
	const articles = tabArticles.filter(
		({ title, source }) =>
			!searchText || `${title} ${source}`.toLowerCase().includes(searchText),
	);
	const isFeed = tab !== "saved" && !(searchText && tabArticles.length);
	const isLoading =
		isFeed && !articles.length && (state.refreshing || state.pending);
	const hasFailed = state.failed && !state.refreshing;
	const showSource =
		tab !== "added" ||
		new Set(tabArticles.map(({ source }) => source)).size > 1;

	// Acode detaches the closed sidebar, which loses the scroll position.
	useEffect(() => {
		if (!rootRef.current) return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries[entries.length - 1].isIntersecting) return;
			if (listRef.current) listRef.current.scrollTop = scrollTopRef.current;
			setNow(Date.now());
			onVisible();
		});
		observer.observe(rootRef.current);
		return () => observer.disconnect();
	}, [onVisible]);

	// The panel can stay open while Acode is in the background or refreshes itself.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a refresh changes the ages too
	useEffect(() => {
		const updateNow = () => setNow(Date.now());
		updateNow();
		document.addEventListener("visibilitychange", updateNow);
		return () => document.removeEventListener("visibilitychange", updateNow);
	}, [state.updatedAt]);

	return (
		<div className="feeds-plugin" dir={getDirection()} ref={rootRef}>
			<Toolbar
				query={query}
				onQueryChange={changeQuery}
				onOpenSettings={onOpenSettings}
			/>
			{tabs.length > 1 && (
				<TopicTabs tabs={tabs} selected={tab} onSelect={selectTab} />
			)}
			<PullToRefresh
				ref={listRef}
				disabled={state.refreshing}
				onRefresh={refresh}
				onScroll={(scrollTop) => {
					scrollTopRef.current = scrollTop;
				}}
			>
				{isFeed && hasFailed && (
					<FailureRow
						isPartial={state.articles.length > 0}
						hasArticles={articles.length > 0}
						onRetry={refresh}
					/>
				)}
				{isFeed && !hasFailed && (articles.length > 0 || isLoading) && (
					<UpdatedRow state={state} now={now} />
				)}
				{isLoading && <Skeleton />}
				{articles.length > 0 && (
					<ArticleList
						articles={articles}
						state={state}
						now={now}
						showSource={showSource}
						onOpen={open}
						onToggleSaved={toggleSaved}
					/>
				)}
				{!articles.length && !isLoading && !(isFeed && hasFailed) && (
					<p className="message" role="status">
						{searchText ? strings.noResults : strings.empty}
					</p>
				)}
			</PullToRefresh>
		</div>
	);

	function getArticles(): TopicArticle[] {
		if (tab === "all") return state.articles;
		if (tab === "saved") return state.saved;
		return state.articles.filter(({ topics }) => topics.includes(tab));
	}

	async function refresh() {
		await store.refresh(true);
		setNow(Date.now());
	}

	function selectTab(next: Tab) {
		setSelectedTab(next);
		scrollToTop();
	}

	function changeQuery(next: string | null) {
		setQuery(next);
		scrollToTop();
	}

	function scrollToTop() {
		scrollTopRef.current = 0;
		listRef.current?.scrollTo(0, 0);
	}

	function toggleSaved(article: TopicArticle) {
		store.toggleSaved(article);
	}

	async function open({ id, url }: TopicArticle) {
		try {
			await openArticle(url);
			store.markRead(id);
		} catch (error) {
			console.error("Feeds:", error);
			acode.require("toast")(strings.openFailed);
		}
	}
}
