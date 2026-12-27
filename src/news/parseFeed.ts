import toUrl from "../toUrl";
import type { Article } from "./types";

const IMAGE_WIDTH = "800";
const MAX_ARTICLES = 25;
const MAX_EXCERPT_LENGTH = 80;
const MAX_IMAGE_BYTES = 300_000;
/** Smaller pictures in feeds are icons, avatars and badges. */
export const MIN_IMAGE_WIDTH = 160;
const DATE_WORDS =
	/\b(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
/** Leaves a post that is nothing but a link. */
const LINK_IN_TEXT = /(\S)\s+https?:\/\/\S+/g;
const BLUESKY_EMBED =
	/(.)\s*\[contains quote post or other embedded content\]\s*$/;
const IMAGE_TAG = /<img\s[^>]*?src=["']([^"']+)["'][^>]*>/gi;
const TRACKING_PIXEL = /\s(?:width|height)=["']?[01]["'\s]/i;
const INLINE_TAGS = /<\/?(?:a|b|code|em|i|span|strong)(?:\s[^>]*)?>/gi;

interface Entry extends Article {
	guid: string;
}

/** @param feedUrl what relative links in the feed start from */
export default function parseFeed(
	xml: string,
	sourceName: string,
	feedUrl: string,
): Article[] {
	const feed = parseXml(xml);
	if (!feed) throw new Error(`${sourceName}: invalid feed`);

	const oldestFirst = [...feed.querySelectorAll("item, entry")]
		.reverse()
		.map((entry) => parseEntry(entry, sourceName, feedUrl))
		.filter((entry) => entry !== null)
		.sort((a, b) => a.publishedAt - b.publishedAt);
	return separateSharedLinks(oldestFirst).reverse().slice(0, MAX_ARTICLES);
}

/**
 * Some feeds link every entry to the same page. The oldest one keeps the link as
 * its id, so that a known headline never counts as new when the link is repeated.
 */
function separateSharedLinks(oldestFirst: Entry[]): Article[] {
	const guids = new Map<string, string>();
	const articles = new Map<string, Article>();
	for (const { guid, ...article } of oldestFirst) {
		const oldestGuid = guids.get(article.id) ?? guid;
		guids.set(article.id, oldestGuid);
		if (guid !== oldestGuid) article.id += ` ${guid}`;
		// A later version of the same entry replaces it.
		articles.delete(article.id);
		articles.set(article.id, article);
	}
	return [...articles.values()];
}

export function readFeedTitle(xml: string): string {
	const feed = parseXml(xml);
	const channel = feed?.querySelector("channel") ?? feed;
	return channel ? cleanTitle(readChild(channel, "title")) : "";
}

/** @returns the root element, or null when it is not an RSS or Atom feed */
function parseXml(xml: string): Element | null {
	const root = new DOMParser().parseFromString(
		xml.trim(),
		"text/xml",
	).documentElement;
	const isFeed =
		["rss", "feed", "RDF"].includes(root.localName) &&
		!root.querySelector("parsererror");
	return isFeed ? root : null;
}

function parseEntry(
	entry: Element,
	sourceName: string,
	feedUrl: string,
): Entry | null {
	const url = parseUrl(entry, feedUrl);
	const publishedAt = Date.parse(
		readChild(entry, "pubDate", "published", "dc:date", "updated"),
	);
	// Aggregators such as Google News name the publisher and repeat it in the title.
	const publisher = entry.localName === "item" && readChild(entry, "source");
	let title = cleanTitle(readChild(entry, "title"));
	if (!title || isDate(title)) title = readExcerpt(entry) || title;
	if (publisher && title.endsWith(` - ${publisher}`))
		title = title.slice(0, -publisher.length - 3);

	if (!url || !title || Number.isNaN(publishedAt)) return null;
	return {
		id: getArticleId(url),
		guid: readChild(entry, "guid", "id") || title,
		title,
		url: url.href,
		source: publisher || sourceName,
		publishedAt: Math.min(publishedAt, Date.now()),
		image: shrinkImage(findImage(entry)),
	};
}

function parseUrl(entry: Element, feedUrl: string): URL | null {
	const links = [...entry.children].filter(
		({ nodeName }) => nodeName === "link",
	);
	const link =
		links.find((element) => element.getAttribute("rel") === "alternate") ??
		links.find((element) => !element.hasAttribute("rel"));
	const href = link?.getAttribute("href") || link?.textContent?.trim();
	const url =
		link && href
			? toUrl(href, getBase(link, feedUrl))
			: toUrl(readChild(entry, "guid"));
	return url && /^https?:$/.test(url.protocol) ? url : null;
}

/** Atom feeds can name another address that their relative links start from. */
function getBase(element: Element, feedUrl: string): string {
	const parent = element.parentElement;
	const outer = parent ? getBase(parent, feedUrl) : feedUrl;
	const base = element.getAttribute("xml:base");
	return (base && toUrl(base, outer)?.href) || outer;
}

function findImage(entry: Element): string | undefined {
	for (const media of entry.querySelectorAll(
		"*|thumbnail, *|content, enclosure",
	)) {
		const width = Number(media.getAttribute("width"));
		if (width > 0 && width < MIN_IMAGE_WIDTH) continue;
		const type = media.getAttribute("type") ?? media.getAttribute("medium");
		const isHeavy = Number(media.getAttribute("fileSize")) > MAX_IMAGE_BYTES;
		const preview = isHeavy && media.querySelector("*|thumbnail");
		const url = (preview || media).getAttribute("url");
		const isImage =
			media.localName === "thumbnail" || type?.startsWith("image");
		if (isImage && url?.startsWith("https://")) return url;
	}
	for (const [tag, src] of readContent(entry).matchAll(IMAGE_TAG)) {
		if (src.startsWith("https://") && !TRACKING_PIXEL.test(tag))
			return decodeEntities(src);
	}
	return undefined;
}

/** WordPress resizes on request. Without it, some covers are 6000 pixels wide. */
function shrinkImage(image: string | undefined): string | undefined {
	if (!image?.includes("/wp-content/uploads/")) return image;
	const url = toUrl(image);
	url?.searchParams.set("w", IMAGE_WIDTH);
	return url?.href;
}

/** Changelogs often link every entry to an anchor on the same page. */
function getArticleId(url: URL): string {
	const params = new URLSearchParams(url.search);
	for (const name of [...params.keys()]) {
		if (name.startsWith("utm_")) params.delete(name);
	}
	const query = params.toString();
	return `${url.host}${url.pathname.replace(/\/$/, "")}${query && `?${query}`}${url.hash}`;
}

/** Changelogs often use the date as the title, which the row shows anyway. */
function isDate(title: string): boolean {
	if (/^\d{4}-\d\d-\d\d$/.test(title)) return true;
	const rest = title.replace(DATE_WORDS, "");
	return (
		rest !== title &&
		/\d/.test(rest) &&
		/^(?:\d|st|nd|rd|th|[\s,./-])+$/.test(rest)
	);
}

/** Describes a post without a title of its own by its first heading and paragraph. */
function readExcerpt(entry: Element): string {
	const { body } = new DOMParser().parseFromString(
		readContent(entry),
		"text/html",
	);
	for (const lineBreak of body.querySelectorAll("br"))
		lineBreak.replaceWith(" ");
	// Mastodon starts a quoting post with the address of the quoted one.
	for (const quote of body.querySelectorAll(".quote-inline")) quote.remove();
	const readFirst = (selector: string) =>
		[...body.querySelectorAll(selector)]
			.map(({ textContent }) => cleanTitle(textContent ?? ""))
			.find(Boolean);
	const heading = readFirst("h1, h2, h3, h4");
	const paragraph = readFirst("p, li") ?? cleanTitle(body.textContent ?? "");
	const text = [heading, paragraph]
		.filter((part) => part && !isDate(part))
		.join(": ")
		.replace(BLUESKY_EMBED, "$1")
		.replace(LINK_IN_TEXT, "$1");
	return shorten(text);
}

function shorten(text: string): string {
	const characters = [...text];
	if (characters.length <= MAX_EXCERPT_LENGTH) return text;
	const cut = characters.slice(0, MAX_EXCERPT_LENGTH).join("");
	const words = cut.replace(/[\s,.;:]+\S*$/, "");
	// Japanese and Chinese have no spaces to cut at, and neither do long links.
	return `${words.length > cut.length / 2 ? words : cut}…`;
}

function readContent(entry: Element): string {
	return readChild(
		entry,
		"content:encoded",
		"content",
		"description",
		"summary",
	);
}

/** @returns the text of the first of these elements that has any */
function readChild(entry: Element, ...names: string[]): string {
	for (const name of names) {
		for (const child of entry.children) {
			const text = child.nodeName === name && child.textContent?.trim();
			if (text) return text;
		}
	}
	return "";
}

/** Many feeds escape titles twice, which leaves HTML entities in the text. */
function cleanTitle(title: string): string {
	return decodeEntities(title.replace(INLINE_TAGS, ""))
		.replace(/\s+/g, " ")
		.trim();
}

function decodeEntities(text: string): string {
	const decoder = document.createElement("textarea");
	decoder.innerHTML = text;
	return decoder.value;
}
