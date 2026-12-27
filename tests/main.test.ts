import { expect, test, vi } from "vitest";
import plugin from "../plugin.json";
import { rss } from "./helpers";

const UNSEEN = "feeds-plugin-unseen";
const HOUR = 3_600_000;

test("follows Acode's settings and shows the dot only for unseen headlines", async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true });
	let init = () => {};
	let unmount = () => {};
	let showPanel = () => {};
	let download = Promise.resolve();
	let headline = "One";
	const listeners = new Map<string, () => void>();
	const pages: { key: string }[][] = [];
	const settings = {
		value: {
			lang: "en-us",
			[plugin.id]: { topics: { ai: false, software: false, apps: false } },
		} as Record<string, unknown>,
		uiSettings: {} as Record<string, object>,
		on: (event: string, listener: () => void) => listeners.set(event, listener),
		off: (event: string) => listeners.delete(event),
		update: async () => listeners.get(`update:${plugin.id}`)?.(),
	};
	const modules: Record<string, unknown> = {
		settings,
		sidebarApps: {
			add: (...[, , , show]: [0, 0, 0, (element: Element) => void]) =>
				show(document.body),
			remove: vi.fn(),
		},
	};
	let onSettingChange = async (_key: string, _value: unknown) => {};
	vi.stubGlobal("acode", {
		require: (name: string) => modules[name],
		addIcon: vi.fn(),
		setPluginInit: (
			id: string,
			start: () => void,
			{ list, cb }: { list: { key: string }[]; cb: typeof onSettingChange },
		) => {
			init = start;
			onSettingChange = cb;
			pages.push(list);
			settings.uiSettings[`plugin-${id}`] = { setTitle: vi.fn() };
		},
		setPluginUnmount: (_: string, stop: () => void) => {
			unmount = stop;
		},
	});
	vi.stubGlobal("cordova", {
		plugin: {
			http: {
				sendRequest: async (
					url: string,
					_: object,
					success: (response: object) => void,
				) => {
					await download;
					const link = `${url}?${headline}`;
					const xml = rss({ title: headline, link });
					success({ data: new TextEncoder().encode(xml).buffer });
				},
			},
		},
	});
	vi.stubGlobal(
		"IntersectionObserver",
		class {
			constructor(callback: (entries: object[]) => void) {
				showPanel = () => callback([{ isIntersecting: true }]);
			}
			observe() {}
			disconnect() {}
		},
	);
	const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
	const isUnseen = () => document.body.classList.contains(UNSEEN);
	const titles = () =>
		[...document.querySelectorAll(".title")].map((title) => title.textContent);

	await import("../src/main");
	init();
	await vi.advanceTimersByTimeAsync(100);
	showPanel();
	await vi.advanceTimersByTimeAsync(100);
	expect(titles()).toContain("One");
	expect(isUnseen()).toBe(false);

	// The download ends while another app is in front of the open panel.
	let finish = () => {};
	download = new Promise((resolve) => {
		finish = resolve;
	});
	headline = "Two";
	vi.setSystemTime(Date.now() + 7 * HOUR);
	document.dispatchEvent(new Event("resume"));
	hidden.mockReturnValue(true);
	document.dispatchEvent(new Event("visibilitychange"));
	finish();
	await vi.advanceTimersByTimeAsync(100);
	expect(isUnseen()).toBe(true);
	hidden.mockReturnValue(false);
	document.dispatchEvent(new Event("visibilitychange"));
	expect(isUnseen()).toBe(false);

	// The plugin's own changes keep the settings page that is open.
	const pageCount = pages.length;
	await onSettingChange("images", false);
	expect(pages).toHaveLength(pageCount);

	// Acode syncs a feed that was added on another device.
	const url = "https://mine.dev/feed";
	settings.value[plugin.id] = { feeds: [{ url, name: "Mine" }] };
	await settings.update();
	await vi.advanceTimersByTimeAsync(100);
	expect(pages.at(-1)?.map(({ key }) => key)).toContain(`removeFeed:${url}`);
	expect(
		[...document.querySelectorAll(".topics button")].map(
			(topic) => topic.textContent,
		),
	).toContain("Added");

	unmount();
	expect(listeners.size).toBe(0);
	vi.useRealTimers();
});
