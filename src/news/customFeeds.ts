import type { Page } from "../host/fetchText";
import toUrl from "../toUrl";
import parseFeed, { readFeedTitle } from "./parseFeed";
import type { CustomFeed } from "./types";

const FEED_LINK = ["rss", "atom"]
	.map((type) => `link[rel~="alternate"][type="application/${type}+xml"]`)
	.join();
/** Nobody waits for more of them to load. */
const MAX_FEED_LINKS = 5;

/** Accepts addresses without "https://", because people rarely type it. */
export function parseAddress(address: string): URL | null {
	const text = address.trim();
	const url = toUrl(
		/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`,
	);
	const isWebsite =
		url && /^https?:$/.test(url.protocol) && url.hostname.includes(".");
	return isWebsite ? url : null;
}

/** Finds the feed at an address, or the first usable one that the website links to. */
export async function findFeed(
	address: string,
	fetchPage: (url: string) => Promise<Page>,
): Promise<CustomFeed> {
	const url = parseAddress(address);
	if (!url) throw new Error("Not a web address");
	const page = await fetchPage(url.href);
	const links = findFeedLinks(page);
	if (!links.length) return describeFeed(page.text, url);
	let failure: unknown;
	for (const link of links) {
		try {
			return describeFeed((await fetchPage(link.href)).text, link);
		} catch (error) {
			failure ??= error;
		}
	}
	throw failure;
}

function describeFeed(xml: string, url: URL): CustomFeed {
	if (!parseFeed(xml, url.hostname, url.href).length)
		throw new Error(`${url.href}: no dated entries`);
	return { url: url.href, name: readFeedTitle(xml) || url.hostname };
}

function findFeedLinks({ text, url }: Page): URL[] {
	// Pages may leave out the <html> tag.
	if (!/<(?:!doctype\s+)?html[\s>]/i.test(text.slice(0, 2000))) return [];
	const page = new DOMParser().parseFromString(text, "text/html");
	return [...page.querySelectorAll(FEED_LINK)]
		.map((link) => link.getAttribute("href"))
		.map((href) => (href ? toUrl(href, url) : null))
		.filter((link) => link !== null)
		.slice(0, MAX_FEED_LINKS);
}
