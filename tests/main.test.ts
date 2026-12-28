import { expect, test, vi } from "vitest";
import plugin from "../plugin.json";
import { rss } from "./helpers";

const UNSEEN = "feeds-plugin-unseen";
const HOUR = 3_600_000;

test("follows Acode's settings and shows the dot only for unseen headlines", async () => {
	vi.useFakeTimers({ shouldAdvanceTime: true });
	vi.spyOn(console, "error").mockImplementation(() => {});
	let init = () => {};
	let unmount = () => {};
	let showPanel = () => {};
	let download = Promise.resolve();
	let headline = "One";
	let olderHeadline = "Older one";
	const toast = vi.fn();
	const pushNotification = vi.fn();
	const openTab = vi.fn(
		(success: () => void, _: () => void, ..._rest: unknown[]) => success(),
	);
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
		toast,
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
		pushNotification,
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
		exec: openTab,
		plugin: {
			http: {
				sendRequest: async (
					url: string,
					_: object,
					success: (response: object) => void,
				) => {
					await download;
					const isOlder = !url.includes("hnrss.org");
					const title = isOlder ? olderHeadline : headline;
					const link = `${url}?${encodeURIComponent(title)}`;
					const date = new Date(Date.now() - (isOlder ? HOUR : 0));
					const xml = rss({ title, link, date });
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
	const readTitles = () =>
		[...document.querySelectorAll(".article.read .title")].map(
			(title) => title.textContent,
		);
	const checkInBackground = async () => {
		vi.setSystemTime(Date.now() + 7 * HOUR);
		hidden.mockReturnValue(true);
		document.dispatchEvent(new Event("resume"));
		await vi.advanceTimersByTimeAsync(100);
	};
	const tapNotification = async (index: number) => {
		pushNotification.mock.calls[index][2].action();
		await vi.advanceTimersByTimeAsync(1000);
	};
	HTMLCanvasElement.prototype.getContext = () => null;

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
	expect(pushNotification).not.toHaveBeenCalled();

	// A notification opens the headline it shows, and the list shows it as read.
	await onSettingChange("notify", true);
	headline = "Three";
	await checkInBackground();
	expect(pushNotification.mock.lastCall?.[1]).toBe("Three");
	openTab.mockImplementationOnce((_, fail) => fail());
	pushNotification.mock.calls[0][2].action();
	await vi.advanceTimersByTimeAsync(0);
	expect(toast).toHaveBeenCalledTimes(1);
	expect(readTitles()).toEqual([]);
	expect(isUnseen()).toBe(true);
	pushNotification.mock.calls[0][2].action();
	await tapNotification(0);
	expect(openTab).toHaveBeenCalledTimes(2);
	const [, , service, command, [address]] = openTab.mock
		.lastCall as unknown[] as [unknown, unknown, string, string, [string]];
	expect([service, command]).toEqual(["CustomTabs", "open"]);
	expect(address).toMatch(/hnrss\.org.*\?Three&/);
	expect(readTitles()).toEqual(["Three"]);
	expect(isUnseen()).toBe(false);

	// The dot stays for the headlines that the notification did not show.
	headline = "Four";
	olderHeadline = "Older four";
	await checkInBackground();
	await tapNotification(1);
	expect(readTitles()).toEqual(["Four"]);
	expect(isUnseen()).toBe(true);
	await tapNotification(0);
	expect(openTab.mock.lastCall?.[4]).toContain(address);
	hidden.mockReturnValue(false);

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

	// Acode keeps the notification after the plugin is gone.
	localStorage.removeItem(plugin.id);
	const openCount = openTab.mock.calls.length;
	await tapNotification(0);
	expect(openTab).toHaveBeenCalledTimes(openCount + 1);
	expect(toast).toHaveBeenCalledTimes(1);
	expect(localStorage.getItem(plugin.id)).toBeNull();

	// After an update, it still reaches the list of the new version.
	vi.resetModules();
	await import("../src/main");
	init();
	await vi.advanceTimersByTimeAsync(5000);
	hidden.mockReturnValue(true);
	expect(readTitles()).toEqual([]);
	await tapNotification(1);
	expect(readTitles()).toEqual(["Four"]);
	unmount();
	vi.useRealTimers();
});
