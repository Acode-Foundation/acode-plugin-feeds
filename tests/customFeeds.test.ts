import { beforeEach, expect, test, vi } from "vitest";
import plugin from "../plugin.json";
import { askToAddFeed, askToRemoveFeed } from "../src/feedDialogs";
import { findFeed, parseAddress } from "../src/news/customFeeds";
import { SOURCES } from "../src/news/sources";
import { SUGGESTIONS } from "../src/news/suggestions";
import { getPreferences } from "../src/preferences";
import { getSettingsItems } from "../src/settingsPage";
import { rss, settings } from "./helpers";

const FEED = "https://blog.dev/feed.xml";
const pages: Record<string, string> = {
	[FEED]: rss({ title: "Post", link: "https://blog.dev/1" }),
	"https://blog.dev/": `<!doctype html><html><head>
		<link rel="alternate" type="application/rss+xml" href="/feed.xml"></head></html>`,
	"https://plain.dev/": "<!doctype html><html><p>No feed</p></html>",
	"https://empty.dev/": "<rss><channel></channel></rss>",
	"https://undated.dev/":
		"<rss><channel><item><title>A</title><link>https://undated.dev/1</link></item></channel></rss>",
	"https://untitled.dev/": rss({
		title: "Post",
		link: "https://u.dev/1",
	}).replace("<title>Feed</title>", ""),
	"https://short.dev/": `<!doctype html><title>Blog</title>
		<link rel=alternate type=application/rss+xml href=https://blog.dev/feed.xml>`,
	"https://many.dev/": `<html><link rel="alternate" type="application/rss+xml" href="https://">
		<link rel="alternate" type="application/rss+xml" href="https://undated.dev/">
		<link rel="alternate" type="application/atom+xml" href="/missing.xml">
		<link rel="alternate" type="application/rss+xml" href="https://blog.dev/feed.xml"></html>`,
	"https://none.dev/": `<html><link rel="alternate" type="application/rss+xml" href="https://undated.dev/"></html>`,
	"https://xhtml.dev/": `<html xmlns="http://www.w3.org/1999/xhtml"><head/></html>`,
};
const redirects: Record<string, string> = {
	"https://old.dev/": "https://blog.dev/",
};
const fetchPage = async (address: string) => {
	const url = redirects[address] ?? address;
	if (!pages[url]) throw new Error("offline");
	return { url, text: pages[url] };
};

const toast = vi.fn();
let hints: { value: string; text: string }[];
/** Picks the first row, or none. Like Acode, it reports being closed first. */
let typed: string | null;
let searched = "";
const palette = (
	getHints: (_: null, query: string) => typeof hints,
	onSelect: (value: string) => void,
	_: string,
	onRemove: () => void,
) => {
	hints = getHints(null, typed ?? searched);
	onRemove();
	if (typed) onSelect(hints[0].value);
};
const confirm = vi.fn();
const loader = { create: vi.fn(), destroy: vi.fn() };

beforeEach(() => {
	vi.clearAllMocks();
	vi.spyOn(console, "error").mockImplementation(() => {});
	settings.value = { lang: "en-us" };
	const modules = { settings, toast, palette, confirm, loader };
	vi.stubGlobal("acode", {
		require: (name: keyof typeof modules) => modules[name],
	});
	vi.stubGlobal("cordova", {
		plugin: {
			http: {
				sendRequest: (
					url: string,
					_: object,
					success: (response: object) => void,
					failure: (response: object) => void,
				) =>
					fetchPage(url).then(
						({ url, text }) =>
							success({ url, data: new TextEncoder().encode(text).buffer }),
						() =>
							failure(
								url.startsWith("http:")
									? {
											status: 301,
											headers: { location: url.replace("http:", "https:") },
										}
									: { status: 404 },
							),
					),
			},
		},
	});
});

test("accepts web addresses with or without a scheme", () => {
	expect(parseAddress(" blog.dev ")?.href).toBe("https://blog.dev/");
	expect(parseAddress("http://blog.dev/feed")?.href).toBe(
		"http://blog.dev/feed",
	);
	for (const address of ["", "hello", "file:///etc/hosts", "ftp://a.dev/x"])
		expect(parseAddress(address)).toBeNull();
	expect(parseAddress("javascript:alert(1)")).toBeNull();
});

test("finds a feed directly or through its website", async () => {
	const feed = { url: FEED, name: "Feed" };
	expect(await findFeed("blog.dev/feed.xml", fetchPage)).toEqual(feed);
	expect(await findFeed("blog.dev", fetchPage)).toEqual(feed);
	expect(await findFeed("old.dev", fetchPage)).toEqual(feed);
	expect(await findFeed("short.dev", fetchPage)).toEqual(feed);
	expect(await findFeed("many.dev", fetchPage)).toEqual(feed);
	expect(await findFeed("untitled.dev", fetchPage)).toEqual({
		url: "https://untitled.dev/",
		name: "untitled.dev",
	});
});

test("rejects pages without a feed", async () => {
	for (const address of [
		"plain.dev",
		"xhtml.dev",
		"empty.dev",
		"undated.dev",
		"none.dev",
		"missing.dev",
	])
		await expect(findFeed(address, fetchPage)).rejects.toThrow();
});

test("adds a feed once and removes it after confirmation", async () => {
	typed = "blog.dev";
	expect(await askToAddFeed()).toBe(true);
	expect(await askToAddFeed()).toBe(true);
	expect(getPreferences().feeds).toEqual([{ url: FEED, name: "Feed" }]);
	expect(getSettingsItems().find(({ text }) => text === "Feed")?.key).toBe(
		`removeFeed:${FEED}`,
	);

	confirm.mockResolvedValueOnce(false);
	expect(await askToRemoveFeed(FEED)).toBe(false);
	confirm.mockResolvedValueOnce(true);
	expect(await askToRemoveFeed(FEED)).toBe(true);
	expect(getPreferences().feeds).toEqual([]);
});

test("explains when no feed was found and saves nothing", async () => {
	typed = null;
	void askToAddFeed();
	expect(loader.create).not.toHaveBeenCalled();
	typed = "plain.dev";
	expect(await askToAddFeed()).toBe(false);
	expect(toast).toHaveBeenCalledWith("No feed found at this address.");
	expect(loader.destroy).toHaveBeenCalledTimes(1);
	expect(settings.value[plugin.id]).toBeUndefined();
});

test("suggests feeds that are not added yet", async () => {
	const [{ name, url }] = SUGGESTIONS;
	pages[url] = pages[FEED];
	typed = null;
	void askToAddFeed();
	expect(hints).toHaveLength(SUGGESTIONS.length);
	typed = name.toUpperCase();
	expect(await askToAddFeed()).toBe(true);
	expect(getPreferences().feeds).toEqual([{ url, name }]);
	typed = null;
	void askToAddFeed();
	expect(hints).toHaveLength(SUGGESTIONS.length - 1);
});

function search(query: string): string[] {
	typed = null;
	searched = query;
	void askToAddFeed();
	searched = "";
	return hints.map(({ value }) => value);
}

test("offers a typed address, after the known feed of that website", () => {
	expect(search("web.dev")).toEqual([
		"https://web.dev/static/blog/feed.xml",
		"https://web.dev/",
	]);
	for (const address of ["php.net", "www.php.net", "http://php.net"])
		expect(search(address)[0]).toBe("https://www.php.net/feed.atom");
	expect(search("cloudflare.com")).toEqual([
		"https://cloudflare.com/",
		"https://blog.cloudflare.com/rss/",
	]);
	expect(search("xkcd.com/about")).toEqual(["https://xkcd.com/about"]);
	expect(search("https://xkcd.com/atom.xml")).toEqual([
		"https://xkcd.com/atom.xml",
	]);
});

test("offers a subject that looks like an address before the website", () => {
	expect(search("node.js")).toEqual([
		"https://nodeweekly.com/rss/",
		"https://node.js/",
	]);
});

test("knows the feed of a website that was already added", async () => {
	const url = "https://web.dev/static/blog/feed.xml";
	pages[url] = pages[FEED];
	typed = "web.dev";
	expect(await askToAddFeed()).toBe(true);
	expect(await askToAddFeed()).toBe(true);
	expect(getPreferences().feeds).toEqual([{ url, name: "web.dev" }]);
});

test("finds suggestions by subject and without their punctuation", () => {
	expect(search("linux")).toHaveLength(3);
	expect(search("CSS").length).toBeGreaterThan(2);
	for (const name of ["It’s FOSS", "it's foss", "its foss"])
		expect(search(name)).toEqual(["https://itsfoss.com/rss/"]);
	expect(search("omg ubuntu")).toHaveLength(1);
	expect(search("zzzz")).toEqual([]);
});

test("does not blame the address when a suggestion cannot be loaded", async () => {
	typed = "nasa";
	expect(await askToAddFeed()).toBe(false);
	expect(toast).toHaveBeenCalledWith(
		"Could not load headlines. Check your connection.",
	);
});

test("does not blame a typed address while offline", async () => {
	const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	typed = "missing.dev";
	expect(await askToAddFeed()).toBe(false);
	onLine.mockRestore();
	expect(toast).toHaveBeenCalledWith(
		"Could not load headlines. Check your connection.",
	);
});

/** Presses Enter after typing, while the palette still has an older row active. */
function enter(query: string, active: string): Promise<boolean> {
	const input = document.createElement("input");
	const $palette = document.createElement("div");
	$palette.id = "palette";
	$palette.append(input);
	document.body.replaceChildren($palette);
	vi.stubGlobal("acode", {
		require: (name: string) =>
			name === "palette"
				? (_: unknown, onSelect: (value: string) => void) =>
						setTimeout(() => {
							expect(input.getAttribute("autocapitalize")).toBe("off");
							input.value = query;
							input.dispatchEvent(
								new KeyboardEvent("keydown", { key: "Enter" }),
							);
							onSelect(active);
						})
				: { settings, toast, loader }[name],
	});
	return askToAddFeed();
}

test("Enter adds what was typed, or the row chosen with the arrow keys", async () => {
	const [, second] = search("weekly");
	expect(await enter("blog.dev", SUGGESTIONS[0].url)).toBe(true);
	expect(getPreferences().feeds).toEqual([{ url: FEED, name: "Feed" }]);

	pages[second] = pages[FEED];
	expect(await enter("weekly", second)).toBe(true);
	expect(getPreferences().feeds[1].url).toBe(second);
});

test("suggests nothing twice or that is already a source", () => {
	const urls = [...SUGGESTIONS, ...SOURCES].map(({ url }) => url);
	expect(new Set(urls).size).toBe(urls.length);
});

test("follows a redirect from http to https", async () => {
	typed = "http://blog.dev/feed.xml";
	expect(await askToAddFeed()).toBe(true);
	typed = "http://missing.dev/feed.xml";
	expect(await askToAddFeed()).toBe(false);
});

test("does not notify unless the user turns it on", () => {
	expect(getPreferences().notify).toBe(false);
});
