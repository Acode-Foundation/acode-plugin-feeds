import type { SettingsItem } from "./host/acode";
import { formatHours, getStrings } from "./i18n";
import { SOURCES } from "./news/sources";
import { TOPICS } from "./news/types";
import {
	getPreferences,
	isSourceEnabled,
	isTopicEnabled,
	savePreferences,
} from "./preferences";

export const ADD_FEED = "addFeed";
export const REMOVE_FEED = "removeFeed:";
const INTERVALS = [1, 3, 6, 12, 24];

export function getSettingsItems(): SettingsItem[] {
	const strings = getStrings();
	const preferences = getPreferences();
	return [
		{
			key: "notify",
			text: strings.notify,
			info: strings.notifyInfo,
			category: strings.general,
			checkbox: preferences.notify,
		},
		{
			key: "intervalHours",
			text: strings.interval,
			category: strings.general,
			value: String(preferences.intervalHours),
			select: INTERVALS.map((hours) => [String(hours), formatHours(hours)]),
			valueText: (hours) => formatHours(Number(hours)),
		},
		{
			key: "images",
			text: strings.images,
			info: strings.imagesInfo,
			category: strings.general,
			checkbox: preferences.images,
		},
		...TOPICS.map((topic) => ({
			key: `topics.${topic}`,
			text: strings[topic],
			category: strings.topics,
			checkbox: isTopicEnabled(topic, preferences),
		})),
		{
			key: ADD_FEED,
			text: strings.addFeed,
			info: strings.feedAddress,
			category: strings.feeds,
			chevron: true,
		},
		...preferences.feeds.map(({ url, name }) => ({
			key: REMOVE_FEED + url,
			text: name,
			info: url,
			category: strings.feeds,
		})),
		...TOPICS.flatMap((topic) =>
			SOURCES.filter((source) => source.topic === topic).map((source) => ({
				key: `sources.${source.id}`,
				text: source.name,
				category: `${strings.sources}: ${strings[topic]}`,
				checkbox: isSourceEnabled(source, preferences),
			})),
		),
	];
}

export async function saveSetting(key: string, value: unknown): Promise<void> {
	const [group, id] = key.split(".");
	if (group === "topics" || group === "sources") {
		await savePreferences({
			[group]: { ...getPreferences()[group], [id]: Boolean(value) },
		});
	} else if (group === "intervalHours") {
		await savePreferences({ intervalHours: Number(value) });
	} else if (group === "notify" || group === "images") {
		await savePreferences({ [group]: Boolean(value) });
	}
}
