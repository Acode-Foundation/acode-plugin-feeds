import locales from "./locales";
import type en from "./locales/en-us.json";

export type Strings = typeof en;

const DEFAULT_LANGUAGE = "en-us";
const INTL_LOCALES: Record<string, string> = {
	"ir-fa": "fa-IR",
	"ln-ln": "ln",
	"mm-unicode": "my-MM",
	// Browsers format dates in Unicode Burmese, which Zawgyi fonts garble.
	"mm-zawgyi": "en-US",
	"pu-in": "pa-IN",
};
const RTL_LANGUAGES = new Set(["ar-ye", "he-il", "ir-fa"]);

export function getLanguage(): string {
	const language = String(acode.require("settings").value.lang).toLowerCase();
	return language in locales ? language : DEFAULT_LANGUAGE;
}

export function getStrings(): Strings {
	return locales[getLanguage()];
}

export function getDirection(): "rtl" | "ltr" {
	return RTL_LANGUAGES.has(getLanguage()) ? "rtl" : "ltr";
}

export function formatHours(hours: number): string {
	return new Intl.NumberFormat(getIntlLocales(), {
		style: "unit",
		unit: "hour",
		unitDisplay: "long",
	}).format(hours);
}

/** As short as possible: "5m ago", "3d ago", "Dec 24" or "Nov 2024". */
export function formatAge(time: number, now: number): string {
	const minutes = Math.floor((now - time) / 60_000);
	if (minutes < 1) return formatRelative(0, "second");
	if (minutes < 60) return formatRelative(-minutes, "minute");
	if (minutes < 24 * 60)
		return formatRelative(-Math.floor(minutes / 60), "hour");
	const days = getDaysAgo(time, now);
	if (days < 7) return formatRelative(-days, "day");
	const isSameYear =
		new Date(time).getFullYear() === new Date(now).getFullYear();
	return new Intl.DateTimeFormat(getIntlLocales(), {
		month: "short",
		...(isSameYear ? { day: "numeric" } : { year: "numeric" }),
	}).format(time);
}

function getDaysAgo(time: number, now: number): number {
	const midnight = (value: number) => new Date(value).setHours(0, 0, 0, 0);
	return Math.round((midnight(now) - midnight(time)) / 86_400_000);
}

function formatRelative(
	value: number,
	unit: Intl.RelativeTimeFormatUnit,
): string {
	// "2h ago" leaves room for the source name in a narrow sidebar.
	// Filipino has no short form: "2h ago" is "2 oras ang nakalipas".
	const styles =
		getLanguage() === "tl-ph" ? [] : (["narrow", "short"] as const);
	for (const style of styles) {
		const text = formatRelativeIn(getIntlLocales(), style, value, unit);
		// Some languages shorten it to a bare "-2 h", and German minutes to "5 m".
		if (!/[-\u2212]\p{Nd}|\p{Nd} m$/u.test(text)) return text;
	}
	return formatRelativeIn(DEFAULT_LANGUAGE, "narrow", value, unit);
}

function formatRelativeIn(
	locales: string | string[],
	style: Intl.RelativeTimeFormatStyle,
	value: number,
	unit: Intl.RelativeTimeFormatUnit,
): string {
	return new Intl.RelativeTimeFormat(locales, {
		numeric: "auto",
		style,
	}).format(value, unit);
}

function getIntlLocales(): string[] {
	const language = getLanguage();
	return [INTL_LOCALES[language] ?? language, DEFAULT_LANGUAGE];
}
