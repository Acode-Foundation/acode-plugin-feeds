import {
	getPreferences,
	isSourceEnabled,
	isTopicEnabled,
} from "../preferences";
import parseFeed from "./parseFeed";
import { getSources } from "./sources";
import {
	type Article,
	type CustomFeed,
	type Source,
	TOPICS,
	type Topic,
	type TopicArticle,
} from "./types";

const CONCURRENT_REQUESTS = 8;
const HOUR = 3_600_000;
const MAX_AGE = 30 * 24 * HOUR;
/** Raising it downloads every source again, for changes to what is cached. */
const CACHE_VERSION = 5;
const MAX_OLDER_IDS = 1000;
const MAX_READ_IDS = 500;

interface CachedSource {
	url: string;
	fetchedAt: number;
	articles: Article[];
}

interface Cache {
	version: number;
	sources: Record<string, CachedSource>;
	knownIds: string[];
	readIds: string[];
	saved: TopicArticle[];
}

export interface NewsState {
	articles: TopicArticle[];
	topics: Topic[];
	newIds: ReadonlySet<string>;
	readIds: ReadonlySet<string>;
	saved: TopicArticle[];
	showImages: boolean;
	updatedAt: number;
	refreshing: boolean;
	failed: boolean;
	/** Some sources were never downloaded, so an empty list says nothing yet. */
	pending: boolean;
}

interface StoreOptions {
	storageKey: string;
	fetchText: (url: string) => Promise<string>;
}

export default class NewsStore {
	#options: StoreOptions;
	#cache: Cache;
	#state: NewsState;
	#failedIds = new Set<string>();
	#listeners = new Set<() => void>();
	#refresh: Promise<TopicArticle[]> | null = null;

	constructor(options: StoreOptions) {
		this.#options = options;
		this.#cache = readCache(options.storageKey);
		this.#state = {
			articles: [],
			topics: [],
			newIds: new Set(),
			readIds: new Set(this.#cache.readIds),
			saved: this.#cache.saved,
			showImages: true,
			updatedAt: 0,
			refreshing: false,
			failed: false,
			pending: false,
		};
		this.sync();
	}

	getState = () => this.#state;

	subscribe = (listener: () => void) => {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	};

	/** Applies the current preferences to the cached headlines. */
	sync(): void {
		const preferences = getPreferences();
		this.#forgetRemovedSources(preferences.feeds);
		this.#setState({
			articles: this.#collectArticles(),
			showImages: preferences.images,
			updatedAt: this.#getUpdatedAt(),
			failed: this.#hasFailedSource(),
			pending: this.#hasPendingSource(),
			topics: [
				...(preferences.feeds.length ? (["added"] as const) : []),
				...TOPICS.filter((topic) => isTopicEnabled(topic, preferences)),
			],
		});
	}

	markRead(id: string): void {
		const readIds = [
			...this.#cache.readIds.filter((readId) => readId !== id),
			id,
		].slice(-MAX_READ_IDS);
		this.#cache.readIds = readIds;
		this.#setState({ readIds: new Set(readIds) });
		this.#saveCache();
	}

	toggleSaved(article: TopicArticle): void {
		const others = this.#cache.saved.filter(({ id }) => id !== article.id);
		this.#cache.saved =
			others.length < this.#cache.saved.length ? others : [article, ...others];
		this.#setState({ saved: this.#cache.saved });
		this.#saveCache();
	}

	/**
	 * Downloads the sources that are due, or all of them when forced.
	 * @returns headlines that were not seen in an earlier refresh
	 */
	async refresh(force = false): Promise<TopicArticle[]> {
		while (this.#refresh) await this.#refresh;
		this.#refresh = this.#downloadSources(force);
		try {
			return await this.#refresh;
		} finally {
			this.#refresh = null;
		}
	}

	async #downloadSources(force: boolean): Promise<TopicArticle[]> {
		const queue = this.#enabledSources().filter(
			(source) => force || this.#isDue(source),
		);
		if (!queue.length) return [];

		this.#setState({ refreshing: true });
		const knownIds = new Set(this.#cache.knownIds);
		const newIds = new Set<string>();
		// A first visit shows what is there instead of waiting for the slowest source.
		let untilFirstLook = this.#state.articles.length
			? Number.POSITIVE_INFINITY
			: Math.ceil(queue.length / 2);

		await Promise.all(
			Array.from({ length: CONCURRENT_REQUESTS }, async () => {
				for (let source = queue.shift(); source; source = queue.shift()) {
					try {
						for (const id of await this.#downloadSource(source)) newIds.add(id);
						this.#failedIds.delete(source.id);
					} catch (error) {
						this.#failedIds.add(source.id);
						console.error("Feeds:", error);
					}
					untilFirstLook--;
					if (untilFirstLook === 0)
						this.#setState({ articles: this.#collectArticles() });
				}
			}),
		);

		const articles = this.#collectArticles();
		const newArticles = articles.filter(
			({ id }) => newIds.has(id) && !knownIds.has(id),
		);
		this.#rememberIds();
		this.#setState({
			articles,
			failed: this.#hasFailedSource(),
			pending: false,
			refreshing: false,
			updatedAt: this.#getUpdatedAt(),
			newIds: newArticles.length
				? new Set(newArticles.map(({ id }) => id))
				: this.#state.newIds,
		});
		this.#saveCache();
		return newArticles;
	}

	/** Everything still in a feed is kept, so that it never counts as new again. */
	#rememberIds(): void {
		const currentIds = new Set(
			Object.values(this.#cache.sources).flatMap(({ articles }) =>
				articles.map(({ id }) => id),
			),
		);
		const olderIds = this.#cache.knownIds.filter((id) => !currentIds.has(id));
		this.#cache.knownIds = [...olderIds.slice(-MAX_OLDER_IDS), ...currentIds];
	}

	/** @returns ids that can count as new, so none for a source's first download */
	async #downloadSource(source: Source): Promise<string[]> {
		const previous = this.#getCached(source);
		const articles = parseFeed(
			await this.#options.fetchText(source.url),
			source.name,
			source.url,
		);
		this.#cache.sources[source.id] = {
			url: source.url,
			fetchedAt: Date.now(),
			articles,
		};
		return previous ? articles.map(({ id }) => id) : [];
	}

	#collectArticles(): TopicArticle[] {
		const oldest = Date.now() - MAX_AGE;
		const collected = new Map<string, TopicArticle>();
		for (const source of this.#enabledSources()) {
			for (const article of this.#getCached(source)?.articles ?? []) {
				// People choose their own feeds, and many blogs post less than monthly.
				if (source.topic !== "added" && article.publishedAt < oldest) continue;
				const existing = collected.get(article.id);
				if (!existing)
					collected.set(article.id, { ...article, topics: [source.topic] });
				else if (!existing.topics.includes(source.topic))
					existing.topics.push(source.topic);
			}
		}
		return [...collected.values()].sort(
			(a, b) => b.publishedAt - a.publishedAt,
		);
	}

	#enabledSources(): Source[] {
		const preferences = getPreferences();
		return getSources(preferences.feeds).filter(
			(source) =>
				isTopicEnabled(source.topic, preferences) &&
				isSourceEnabled(source, preferences),
		);
	}

	#forgetRemovedSources(feeds: CustomFeed[]): void {
		const ids = new Set(getSources(feeds).map(({ id }) => id));
		const removed = Object.keys(this.#cache.sources).filter(
			(id) => !ids.has(id),
		);
		if (!removed.length) return;
		for (const id of removed) delete this.#cache.sources[id];
		this.#saveCache();
	}

	#hasFailedSource(): boolean {
		return this.#enabledSources().some(({ id }) => this.#failedIds.has(id));
	}

	#hasPendingSource(): boolean {
		return this.#enabledSources().some(
			(source) => !this.#getCached(source) && !this.#failedIds.has(source.id),
		);
	}

	#getUpdatedAt(): number {
		return Math.max(
			0,
			...this.#enabledSources().map(
				(source) => this.#getCached(source)?.fetchedAt ?? 0,
			),
		);
	}

	#isDue(source: Source): boolean {
		const fetchedAt = this.#getCached(source)?.fetchedAt ?? 0;
		const age = Date.now() - fetchedAt;
		// It is negative when the device clock was ahead during the last download.
		return age < 0 || age >= getPreferences().intervalHours * HOUR;
	}

	#getCached(source: Source): CachedSource | undefined {
		const cached = this.#cache.sources[source.id];
		return cached?.url === source.url ? cached : undefined;
	}

	#setState(changes: Partial<NewsState>): void {
		this.#state = { ...this.#state, ...changes };
		for (const listener of this.#listeners) listener();
	}

	#saveCache(): void {
		try {
			localStorage.setItem(
				this.#options.storageKey,
				JSON.stringify(this.#cache),
			);
		} catch (error) {
			console.error("Feeds: could not save headlines", error);
		}
	}
}

function readCache(storageKey: string): Cache {
	const empty: Cache = {
		version: CACHE_VERSION,
		sources: {},
		knownIds: [],
		readIds: [],
		saved: [],
	};
	try {
		const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
		const cache = { ...empty, ...saved, version: CACHE_VERSION };
		return saved.version === CACHE_VERSION ? cache : { ...cache, sources: {} };
	} catch {
		return empty;
	}
}
