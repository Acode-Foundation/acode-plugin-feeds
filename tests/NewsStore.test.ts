import { beforeEach, expect, test, vi } from "vitest";
import plugin from "../plugin.json";
import NewsStore from "../src/news/NewsStore";
import { getSources } from "../src/news/sources";
import { TOPICS } from "../src/news/types";
import { rss, settings } from "./helpers";

const FIRST = "https://techcrunch.com/feed/";
const SECOND = "https://www.theverge.com/rss/index.xml";
let feeds: Record<string, string>;
const fetchText = vi.fn(async (url: string) => {
	if (!feeds[url]) throw new Error("offline");
	return feeds[url];
});

beforeEach(() => {
	localStorage.clear();
	fetchText.mockClear();
	vi.spyOn(console, "error").mockImplementation(() => {});
	enableSources("techcrunch");
	feeds = { [FIRST]: rss({ title: "One", link: "https://a.dev/1" }) };
});

test("does not report the first download as new", async () => {
	const store = createStore();
	expect(await store.refresh()).toEqual([]);
	expect(store.getState().articles).toHaveLength(1);
});

test("reports a headline as new only once, also after a restart", async () => {
	await createStore().refresh();
	feeds[FIRST] = rss(
		{ title: "Two", link: "https://a.dev/2" },
		{ title: "One", link: "https://a.dev/1" },
	);
	const restarted = createStore();
	expect((await restarted.refresh(true)).map(({ title }) => title)).toEqual([
		"Two",
	]);
	expect(await createStore().refresh(true)).toEqual([]);
});

test("waits for the interval before downloading again", async () => {
	await createStore().refresh();
	await createStore().refresh();
	expect(fetchText).toHaveBeenCalledTimes(1);
	vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 3_600_000);
	await createStore().refresh();
	expect(fetchText).toHaveBeenCalledTimes(2);
	vi.restoreAllMocks();
});

test("downloads again when the device clock was ahead the last time", async () => {
	const now = Date.now();
	vi.spyOn(Date, "now").mockReturnValue(now + 365 * 24 * 3_600_000);
	await createStore().refresh();
	vi.mocked(Date.now).mockReturnValue(now);
	await createStore().refresh();
	expect(fetchText).toHaveBeenCalledTimes(2);
	await createStore().refresh();
	expect(fetchText).toHaveBeenCalledTimes(2);
	vi.restoreAllMocks();
});

test("keeps cached headlines when a source fails", async () => {
	const store = createStore();
	await store.refresh();
	feeds = {};
	await store.refresh(true);
	expect(store.getState()).toMatchObject({ failed: true, refreshing: false });
	expect(store.getState().articles).toHaveLength(1);
});

test("merges a story found in two sources", async () => {
	enableSources("techcrunch", "openai");
	feeds["https://openai.com/news/rss.xml"] = feeds[FIRST];
	const store = createStore();
	await store.refresh();
	expect(store.getState().articles).toMatchObject([{ topics: ["tech", "ai"] }]);
});

test("downloads only the added source and does not call it new", async () => {
	const store = createStore();
	await store.refresh();
	enableSources("techcrunch", "verge");
	feeds[SECOND] = rss({ title: "Verge", link: "https://v.dev/1" });
	expect(await store.refresh()).toEqual([]);
	expect(fetchText).toHaveBeenLastCalledWith(SECOND);
	expect(store.getState().articles).toHaveLength(2);
});

test("hides sources of a disabled topic", async () => {
	const store = createStore();
	await store.refresh();
	(settings.value[plugin.id] as { topics: object }).topics = { tech: false };
	store.sync();
	expect(store.getState().articles).toEqual([]);
	expect(store.getState().topics).not.toContain("tech");
});

test("downloads again when the cache format is outdated", async () => {
	await createStore().refresh();
	const { version, ...cache } = JSON.parse(localStorage.getItem("test") ?? "");
	expect(version).toBeGreaterThan(1);
	localStorage.setItem("test", JSON.stringify(cache));
	await createStore().refresh();
	expect(fetchText).toHaveBeenCalledTimes(2);
});

test("shows an added feed under its own topic until it is removed", async () => {
	const url = "https://mine.dev/feed";
	const preferences = settings.value[plugin.id] as { feeds?: object[] };
	preferences.feeds = [{ url, name: "Mine" }];
	feeds[url] = rss({ title: "Hello", link: "https://mine.dev/1" });
	const store = createStore();
	await store.refresh();
	expect(store.getState().topics[0]).toBe("added");
	expect(
		store.getState().articles.find(({ source }) => source === "Mine"),
	).toMatchObject({ title: "Hello", topics: ["added"] });

	preferences.feeds = [];
	store.sync();
	expect(store.getState().topics).not.toContain("added");
	expect(store.getState().articles.map(({ title }) => title)).toEqual(["One"]);
	expect(localStorage.getItem("test")).not.toContain("mine.dev/feed");
	await store.refresh(true);
	expect(store.getState().articles).toHaveLength(1);
});

test("shows old posts of an added feed and never as new again", async () => {
	const url = "https://quiet.dev/feed";
	const preferences = settings.value[plugin.id] as { feeds?: object[] };
	preferences.feeds = [{ url, name: "Quiet" }];
	const date = new Date(Date.now() - 400 * 24 * 3_600_000);
	feeds[url] = rss({ title: "Old", link: "https://quiet.dev/1", date });
	const store = createStore();
	await store.refresh();
	expect(store.getState().articles.at(-1)?.title).toBe("Old");

	for (let round = 0; round < 70; round++) {
		feeds["https://techcrunch.com/feed/"] = rss(
			...Array.from({ length: 25 }, (_, index) => ({
				title: "Post",
				link: `https://t.co/${round}-${index}`,
			})),
		);
		const added = await store.refresh(true);
		expect(added.map(({ title }) => title)).not.toContain("Old");
	}
});

test("keeps the new marks when only old posts are downloaded again", async () => {
	enableSources("techcrunch", "openai");
	const old = new Date(Date.now() - 60 * 24 * 3_600_000);
	feeds["https://openai.com/news/rss.xml"] = rss({
		title: "Old",
		link: "https://o.dev/old",
		date: old,
	});
	const store = createStore();
	await store.refresh();
	feeds["https://techcrunch.com/feed/"] = rss({
		title: "Fresh",
		link: "https://t.co/fresh",
	});
	expect(await store.refresh(true)).toHaveLength(1);
	expect(await store.refresh(true)).toEqual([]);
	expect([...store.getState().newIds]).toEqual(["t.co/fresh"]);
});

test("shows the first headlines without waiting for a slow source", async () => {
	enableSources("techcrunch", "openai");
	let finish = () => {};
	const store = new NewsStore({
		storageKey: "test",
		fetchText: async (url) => {
			if (url.includes("openai"))
				await new Promise<void>((resolve) => {
					finish = resolve;
				});
			return rss({ title: "One", link: `${url}/1` });
		},
	});
	expect(store.getState().pending).toBe(true);
	const refresh = store.refresh();
	await vi.waitFor(() => expect(store.getState().articles).toHaveLength(1));
	expect(store.getState().refreshing).toBe(true);
	finish();
	await refresh;
	expect(store.getState()).toMatchObject({ pending: false, refreshing: false });
	expect(store.getState().articles).toHaveLength(2);
});

test("forgets a failure when the broken feed is removed", async () => {
	const preferences = settings.value[plugin.id] as { feeds?: object[] };
	preferences.feeds = [{ url: "https://broken.dev/feed", name: "Broken" }];
	const store = createStore();
	await store.refresh();
	expect(store.getState().failed).toBe(true);
	preferences.feeds = [];
	store.sync();
	expect(store.getState().failed).toBe(false);
});

test("follows developer sources by default", () => {
	const isEnabled = (id: string) =>
		getSources([]).find((source) => source.id === id)?.enabled;
	for (const id of [
		"new-stack",
		"css-tricks",
		"react-native",
		"nodejs",
		"python",
		"chrome-developers",
	])
		expect(isEnabled(id), id).toBe(true);
	for (const id of ["techcrunch", "verge"])
		expect(isEnabled(id), id).toBe(false);
});

test("remembers read headlines", async () => {
	createStore().markRead("a.dev/1");
	expect(createStore().getState().readIds.has("a.dev/1")).toBe(true);
});

test("has default sources for every topic and unique ids", () => {
	const sources = getSources([]);
	expect(new Set(sources.map(({ id }) => id)).size).toBe(sources.length);
	for (const topic of TOPICS)
		expect(sources.some((s) => s.topic === topic && s.enabled)).toBe(true);
});

function createStore() {
	return new NewsStore({ storageKey: "test", fetchText });
}

function enableSources(...ids: string[]) {
	settings.value[plugin.id] = {
		sources: Object.fromEntries(
			getSources([]).map(({ id }) => [id, ids.includes(id)]),
		),
	};
}
