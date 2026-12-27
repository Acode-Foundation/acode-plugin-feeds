import { expect, test } from "vitest";
import { formatAge, formatHours, getDirection, getStrings } from "../src/i18n";
import locales from "../src/i18n/locales";
import { getSettingsItems } from "../src/settingsPage";
import { settings } from "./helpers";

test.each(Object.keys(locales))("%s is complete", (language) => {
	settings.value.lang = language;
	const strings = getStrings();
	expect(Object.keys(strings)).toEqual(Object.keys(locales["en-us"]));
	expect(Object.values(strings).every(Boolean)).toBe(true);
	expect(strings.newHeadlines).toContain("{count}");
	const noon = new Date(2026, 0, 5, 12).getTime();
	const day = 24 * 60;
	for (const minutes of [0, 46, 120, day, 3 * day, 20 * day, 400 * day])
		expect(formatAge(noon - minutes * 60_000, noon)).toMatch(/^[^-\u2212]+$/);
	expect(strings.updated).toContain("{time}");
	expect(formatHours(6)).toBeTruthy();
	expect(getSettingsItems().every(({ text }) => text)).toBe(true);
});

test("falls back to English and detects right-to-left languages", () => {
	settings.value.lang = "xx-xx";
	expect(getStrings()).toBe(locales["en-us"]);
	expect(getDirection()).toBe("ltr");
	settings.value.lang = "ar-ye";
	expect(getDirection()).toBe("rtl");
});

test("keeps ages short", () => {
	settings.value.lang = "en-us";
	const noon = new Date(2026, 11, 27, 12).getTime();
	const age = (days: number) => formatAge(noon - days * 86_400_000, noon);
	expect([0, 0.2, 1, 3, 10, 400].map(age)).toEqual([
		"now",
		"4h ago",
		"yesterday",
		"3d ago",
		"Dec 17",
		"Nov 2025",
	]);
});
