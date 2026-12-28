import openArticle from "./host/openArticle";
import { getStrings } from "./i18n";
import type { Article } from "./news/types";

/** The browser needs a moment to cover Acode, and a second tap would open it twice. */
const OPENING_TIME = 1000;

let openedAt = Number.NEGATIVE_INFINITY;

export default async function readArticle(
	{ id, url }: Article,
	markRead: (id: string) => void,
): Promise<void> {
	if (performance.now() - openedAt < OPENING_TIME) return;
	openedAt = performance.now();
	try {
		await openArticle(url);
		markRead(id);
	} catch (error) {
		openedAt = Number.NEGATIVE_INFINITY;
		console.error("Feeds:", error);
		acode.require("toast")(getStrings().openFailed);
	}
}
