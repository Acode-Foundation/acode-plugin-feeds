import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import plugin from "../plugin.json";
import openArticle from "../src/host/openArticle";
import NewsStore from "../src/news/NewsStore";
import { getSources } from "../src/news/sources";
import App from "../src/ui/App";
import { rss, settings } from "./helpers";

const exec = vi.fn((success: () => void) => success());
let online: boolean;

beforeEach(() => {
	localStorage.clear();
	online = true;
	exec.mockClear();
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.stubGlobal("cordova", { exec });
	vi.stubGlobal(
		"IntersectionObserver",
		class {
			observe() {}
			disconnect() {}
		},
	);
	Element.prototype.scrollTo = vi.fn();
	Element.prototype.scrollIntoView = vi.fn();
	HTMLCanvasElement.prototype.getContext = () => null;
	settings.value.lang = "en-us";
	settings.value[plugin.id] = {
		sources: Object.fromEntries(
			getSources([]).map(({ id }) => [
				id,
				["techcrunch", "github"].includes(id),
			]),
		),
	};
});

afterEach(cleanup);

test("filters by topic and by search text", async () => {
	await renderApp();
	click("Programming");
	expect(titles()).toEqual(["Improving code review"]);
	click("All");
	click("Search headlines");
	const field = screen.getByRole("searchbox");
	fireEvent.change(field, { target: { value: "ROBOT" } });
	await waitFor(() => expect(titles()).toEqual(["Robot news"]));
	fireEvent.change(field, { target: { value: "zzz" } });
	await screen.findByText("No matching headlines.");
	click("Search headlines");
	await waitFor(() => expect(titles()).toHaveLength(2));
});

test("saves an article and removes it again", async () => {
	await renderApp();
	fireEvent.click(screen.getAllByRole("button", { name: "Save article" })[0]);
	click("Saved");
	expect(titles()).toHaveLength(1);
	click("Remove from saved");
	expect(titles()).toHaveLength(2);
	expect(screen.queryByRole("button", { name: "Saved" })).toBeNull();
});

test("opens an article in a custom tab and marks it as read", async () => {
	const store = await renderApp();
	click("Robot news");
	const [, , service, action, [url]] = exec.mock.calls[0] as unknown[] as [
		unknown,
		unknown,
		string,
		string,
		[string],
	];
	expect([service, action]).toEqual(["CustomTabs", "open"]);
	expect(url).toBe("https://t.dev/1?id=7&utm_source=acode&utm_medium=referral");
	await waitFor(() => expect(store.getState().readIds.size).toBe(1));
});

test("leaves the rest of an article's address as it is", async () => {
	void openArticle(
		"https://a.dev/index.php?/archives/1-x.html&utm_medium=rss#c",
	);
	const [, , , , [url]] = exec.mock.calls[0] as unknown[] as string[][];
	expect(url).toBe(
		"https://a.dev/index.php?/archives/1-x.html&utm_source=acode&utm_medium=referral#c",
	);
});

test("tries a failed picture again after the next download", async () => {
	const store = await renderApp();
	const image = () => document.querySelector("img");
	fireEvent.error(image() as Element);
	expect(image()).toBeNull();
	vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
	await act(() => store.refresh(true));
	expect(image()).not.toBeNull();
	vi.mocked(Date.now).mockRestore();
});

test("finds a capital I on a Turkish device", async () => {
	const toLowerCase = vi
		.spyOn(String.prototype, "toLocaleLowerCase")
		.mockImplementation(function (this: string) {
			return this.replace(/I/g, "ı").toLowerCase();
		});
	await renderApp();
	click("Search headlines");
	const field = screen.getByRole("searchbox");
	fireEvent.change(field, { target: { value: "improving" } });
	await waitFor(() => expect(titles()).toEqual(["Improving code review"]));
	toLowerCase.mockRestore();
});

test("refreshes when the list is pulled down far enough", async () => {
	const store = await renderApp();
	const refresh = vi.spyOn(store, "refresh");
	const list = document.querySelector(".articles") as HTMLElement;
	pull(list, 60);
	expect(refresh).not.toHaveBeenCalled();
	pull(list, 140);
	expect(refresh).toHaveBeenCalledWith(true);
	await waitFor(() => expect(store.getState().refreshing).toBe(false));
});

test("offers a retry when nothing could be loaded", async () => {
	online = false;
	await renderApp();
	online = true;
	click("Try again");
	await waitFor(() => expect(titles()).toHaveLength(2));
	expect(screen.queryByText("Try again")).toBeNull();
});

test("shows that it is loading before the first download starts", () => {
	const store = new NewsStore({
		storageKey: "test",
		fetchText: () => new Promise(() => {}),
	});
	render(<App store={store} onOpenSettings={vi.fn()} onVisible={vi.fn()} />);
	screen.getByText("Loading headlines…");
	expect(document.querySelector(".skeleton")).not.toBeNull();
	expect(screen.queryByText("No headlines here yet.")).toBeNull();
	click("Search headlines");
	fireEvent.change(screen.getByRole("searchbox"), { target: { value: "a" } });
	expect(screen.queryByText("No matching headlines.")).toBeNull();
});

test("updates the ages when Acode comes back with the panel open", async () => {
	await renderApp();
	const later = Date.now() + 3 * 3_600_000;
	vi.spyOn(Date, "now").mockReturnValue(later);
	fireEvent(document, new Event("visibilitychange"));
	await waitFor(() =>
		expect(document.querySelector(".age")?.textContent).toBe("3h ago"),
	);
	vi.mocked(Date.now).mockRestore();
});

test("names the source only when added feeds differ", async () => {
	const preferences = settings.value[plugin.id] as { feeds?: object[] };
	preferences.feeds = [{ url: "https://mine.dev/feed", name: "Mine" }];
	await renderApp();
	click("Added");
	expect(titles()).toEqual(["Robot news"]);
	expect(document.querySelector(".source")).toBeNull();
	click("All");
	expect(document.querySelector(".source")).not.toBeNull();
});

async function renderApp() {
	const store = new NewsStore({
		storageKey: "test",
		fetchText: async (url) => {
			if (!online) throw new Error("offline");
			return url.includes("github")
				? rss({ title: "Improving code review", link: "https://g.dev/1" })
				: rss({
						title: "Robot news",
						link: "https://t.dev/1?id=7&amp;utm_source=rss",
					}).replace(
						"<item>",
						'<item><enclosure type="image/png" url="https://t.dev/1.png"/>',
					);
		},
	});
	await store.refresh();
	render(<App store={store} onOpenSettings={vi.fn()} onVisible={vi.fn()} />);
	return store;
}

function pull(list: HTMLElement, distance: number) {
	fireEvent.touchStart(list, { touches: [{ clientX: 0, clientY: 0 }] });
	fireEvent.touchMove(list, { touches: [{ clientX: 0, clientY: distance }] });
	fireEvent.touchEnd(list);
}

function click(name: string) {
	fireEvent.click(screen.getByRole("button", { name }));
}

function titles() {
	return [...document.querySelectorAll(".title")].map(
		({ textContent }) => textContent,
	);
}
