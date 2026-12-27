import plugin from "../plugin.json";
import type { CustomFeed, Source, Topic } from "./news/types";

export interface Preferences {
	notify: boolean;
	images: boolean;
	intervalHours: number;
	topics: Partial<Record<Topic, boolean>>;
	sources: Record<string, boolean>;
	feeds: CustomFeed[];
}

/** What the plugin itself saved last. */
let lastSaved: unknown;

export function getPreferences(): Preferences {
	const saved = acode.require("settings").value[plugin.id] as
		| Partial<Preferences>
		| undefined;
	return {
		notify: false,
		images: true,
		intervalHours: 6,
		topics: {},
		sources: {},
		feeds: [],
		...saved,
	};
}

export async function savePreferences(
	changes: Partial<Preferences>,
): Promise<void> {
	const settings = acode.require("settings");
	lastSaved = { ...getPreferences(), ...changes };
	settings.value[plugin.id] = lastSaved;
	await settings.update(false);
}

/** Acode changes them to sync another device, or after an edit of its settings file. */
export function areChangedByAcode(): boolean {
	return acode.require("settings").value[plugin.id] !== lastSaved;
}

export function isTopicEnabled(topic: Topic, preferences: Preferences) {
	return preferences.topics[topic] ?? true;
}

export function isSourceEnabled(source: Source, preferences: Preferences) {
	return preferences.sources[source.id] ?? source.enabled;
}
