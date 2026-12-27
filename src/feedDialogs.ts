import type { Hint } from "./host/acode";
import { fetchPage } from "./host/fetchText";
import { getStrings } from "./i18n";
import { findFeed, parseAddress } from "./news/customFeeds";
import { SUGGESTIONS, type Suggestion } from "./news/suggestions";
import { getPreferences, savePreferences } from "./preferences";

/** @returns whether a feed was added */
export async function askToAddFeed(): Promise<boolean> {
	const strings = getStrings();
	const address = await pickAddress();

	const suggestion = SUGGESTIONS.find(({ url }) => url === address);
	const loader = acode.require("loader");
	loader.create(strings.addFeed, strings.loading);
	try {
		const feed = await findFeed(address, fetchPage);
		if (suggestion) feed.name = suggestion.name;
		const others = getPreferences().feeds.filter(({ url }) => url !== feed.url);
		await savePreferences({ feeds: [...others, feed] });
		return true;
	} catch (error) {
		console.error("Feeds:", error);
		const isUnreachable = suggestion || !navigator.onLine;
		acode.require("toast")(isUnreachable ? strings.failed : strings.feedFailed);
		return false;
	} finally {
		loader.destroy();
	}
}

/** @returns whether the feed was removed */
export async function askToRemoveFeed(feedUrl: string): Promise<boolean> {
	const { feeds } = getPreferences();
	const feed = feeds.find(({ url }) => url === feedUrl);
	if (!feed) return false;
	const isConfirmed = await acode.require("confirm")(
		feed.name,
		getStrings().removeFeed,
		false,
		{ danger: true },
	);
	if (!isConfirmed) return false;
	await savePreferences({ feeds: feeds.filter((other) => other !== feed) });
	return true;
}

/**
 * Offers suggestions, and accepts any address that is typed or pasted instead.
 * It never resolves when the palette is closed without a choice, because a tap on
 * a row hides the keyboard, and so closes the palette, before the row is chosen.
 */
function pickAddress(): Promise<string> {
	return new Promise((resolve) => {
		let entered: string | undefined;
		acode.require("palette")(
			(_, query = "") => getHints(query),
			(value) => resolve(entered === undefined ? value : match(entered, value)),
			getStrings().feedAddress,
			// Without this, Acode focuses the editor behind the settings.
			() => {},
			{ dynamic: true },
		);
		const input = document.querySelector<HTMLInputElement>("#palette input");
		input?.setAttribute("autocapitalize", "off");
		input?.addEventListener("keydown", ({ key }) => {
			entered = key === "Enter" ? input.value : undefined;
		});
	});
}

/** The palette updates its rows late, so Enter can choose one from before the last typing. */
function match(query: string, value: string): string {
	const values = getHints(query).map((hint) => hint.value);
	return values.includes(value) ? value : (values[0] ?? "");
}

function getHints(query: string): Hint[] {
	const text = normalize(query);
	const address = parseAddress(query);
	const added = new Set(getPreferences().feeds.map(({ url }) => url));
	const isTypedSite = ({ url }: Suggestion) =>
		address?.pathname === "/" && getSite(new URL(url)) === getSite(address);
	const isLikely = (suggestion: Suggestion) =>
		isTypedSite(suggestion) ||
		normalize(`${suggestion.name} ${suggestion.keywords}`).includes(text);
	const matches = SUGGESTIONS.filter(
		(suggestion) =>
			// Many websites do not link to their feed, so theirs is offered even when added.
			isTypedSite(suggestion) ||
			(!added.has(suggestion.url) &&
				(isLikely(suggestion) || normalize(suggestion.url).includes(text))),
	);
	if (!address || matches.some(({ url }) => url === address.href))
		return matches.map(createSuggestionHint);

	// Some subjects look like an address, such as "node.js".
	return [
		...matches.filter(isLikely).map(createSuggestionHint),
		createHint(address.href, address.hostname, getStrings().addFeed),
		...matches
			.filter((suggestion) => !isLikely(suggestion))
			.map(createSuggestionHint),
	];
}

function createSuggestionHint({ name, url }: Suggestion): Hint {
	return createHint(url, name, getSite(new URL(url)));
}

/** Lets "its foss" and "it's foss" find "It’s FOSS". */
function normalize(text: string): string {
	return text.trim().toLowerCase().replace(/[’'!]/g, "");
}

function getSite({ hostname }: URL): string {
	return hostname.replace(/^www\./, "");
}

/** Shows the label small, at the end of the row. */
function createHint(value: string, name: string, label: string): Hint {
	return { value, text: `<span>${name}</span><small>${label}</small>` };
}
