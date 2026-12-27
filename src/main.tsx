import { createRoot, type Root } from "react-dom/client";
import plugin from "../plugin.json";
import { askToAddFeed, askToRemoveFeed } from "./feedDialogs";
import type { SettingsPage } from "./host/acode";
import fetchText from "./host/fetchText";
import { getStrings } from "./i18n";
import icon from "./icon.svg";
import NewsStore from "./news/NewsStore";
import { areChangedByAcode, getPreferences } from "./preferences";
import {
	ADD_FEED,
	getSettingsItems,
	REMOVE_FEED,
	saveSetting,
} from "./settingsPage";
import App from "./ui/App";
import css from "./ui/styles.css";

const UNSEEN_CLASS = "feeds-plugin-unseen";
const ICON_CLASS = "feeds-plugin-icon";
/** Lets the editor finish starting before the feeds are downloaded. */
const STARTUP_DELAY = 3000;

const settings = acode.require("settings");
const sidebarApps = acode.require("sidebarApps");
const container = document.createElement("div");
const style = document.createElement("style");
let root: Root | null = null;
let store: NewsStore | null = null;
let settingsPage: SettingsPage | undefined;
let startupTimer: ReturnType<typeof setTimeout> | undefined;

registerPlugin();
acode.setPluginUnmount(plugin.id, unmount);

function registerPlugin(): void {
	acode.setPluginInit(plugin.id, init, {
		list: getSettingsItems(),
		cb: onSettingChange,
	});
	const newPage = settings.uiSettings[`plugin-${plugin.id}`];
	if (!newPage) return;
	// Acode's plugin page keeps the first object, so that one must show the new page.
	settingsPage = settingsPage
		? Object.defineProperties(
				settingsPage,
				Object.getOwnPropertyDescriptors(newPage),
			)
		: newPage;
	settings.uiSettings[`plugin-${plugin.id}`] = settingsPage;
	// Acode titles the page with the plugin id.
	settingsPage.setTitle(getStrings().name);
}

function init(): void {
	store = new NewsStore({ storageKey: plugin.id, fetchText });
	style.textContent = css;
	document.head.append(style);
	container.className = "feeds-plugin-root";
	root = createRoot(container);
	render();

	// Acode keeps the icon of an earlier version until it restarts.
	document.head.querySelector(`style[icon="${ICON_CLASS}"]`)?.remove();
	acode.addIcon(ICON_CLASS, `data:image/svg+xml;base64,${icon}`, {
		monochrome: true,
	});
	sidebarApps.add(
		ICON_CLASS,
		plugin.id,
		getStrings().name,
		(element) => element.append(container),
		false,
	);
	settings.on("update:lang", applySettings);
	settings.on(`update:${plugin.id}`, onPreferencesChange);
	document.addEventListener("resume", checkForNews);
	document.addEventListener("visibilitychange", onVisibilityChange);
	startupTimer = setTimeout(checkForNews, STARTUP_DELAY);
}

function unmount(): void {
	clearTimeout(startupTimer);
	document.removeEventListener("resume", checkForNews);
	document.removeEventListener("visibilitychange", onVisibilityChange);
	settings.off("update:lang", applySettings);
	settings.off(`update:${plugin.id}`, onPreferencesChange);
	sidebarApps.remove(plugin.id);
	root?.unmount();
	style.remove();
	document.body.classList.remove(UNSEEN_CLASS);
	root = null;
	store = null;
}

function render(): void {
	if (store)
		root?.render(
			<App
				store={store}
				onOpenSettings={openSettings}
				onVisible={onPanelVisible}
			/>,
		);
}

async function checkForNews(): Promise<void> {
	const articles = await store?.refresh();
	if (!store || !articles?.length || isPanelVisible()) return;
	document.body.classList.add(UNSEEN_CLASS);
	if (!getPreferences().notify) return;
	const strings = getStrings();
	acode.pushNotification(
		strings.newHeadlines.replace("{count}", String(articles.length)),
		articles[0].title,
		{ icon: ICON_CLASS, action: openSidebar },
	);
}

async function onSettingChange(key: string, value: unknown): Promise<void> {
	if (key === ADD_FEED) {
		if (!(await askToAddFeed())) return;
		reopenSettings();
	} else if (key.startsWith(REMOVE_FEED)) {
		if (!(await askToRemoveFeed(key.slice(REMOVE_FEED.length)))) return;
		reopenSettings();
	} else {
		await saveSetting(key, value);
	}
	store?.sync();
	await checkForNews();
}

function onPanelVisible(): void {
	document.body.classList.remove(UNSEEN_CLASS);
	// Nobody should wait for the startup delay, or find an old error, in an empty panel.
	const state = store?.getState();
	if (!state || state.refreshing) return;
	if (!state.pending && state.articles.length) return;
	clearTimeout(startupTimer);
	void checkForNews();
}

/** The panel can still be open when the user comes back to Acode. */
function onVisibilityChange(): void {
	if (isPanelVisible()) onPanelVisible();
}

function isPanelVisible(): boolean {
	return container.isConnected && !document.hidden;
}

function onPreferencesChange(): void {
	if (areChangedByAcode()) applySettings();
}

function applySettings(): void {
	registerPlugin();
	render();
	store?.sync();
	void checkForNews();
}

function openSettings(): void {
	if (isSidebarOpen()) acode.exec("toggle-sidebar");
	settingsPage?.show();
}

/** Acode builds the page once, so a changed list of feeds needs a new page. */
function reopenSettings(): void {
	// Not settingsPage.hide(): after a language change that is a page not yet shown.
	acode.require("actionStack").get(plugin.id)?.action();
	registerPlugin();
	settingsPage?.show();
	// The old page is still in the document while it fades out.
	settingsPage
		?.getListElement()
		.querySelector(`[data-key="${ADD_FEED}"]`)
		?.scrollIntoView({ block: "center" });
}

function openSidebar(): void {
	// Acode detaches the whole sidebar while it is closed.
	if (!findSidebarIcon()) acode.exec("toggle-sidebar");
	findSidebarIcon()?.click();
}

function findSidebarIcon(): HTMLElement | null {
	return document.querySelector(
		`[data-action="sidebar-app"][data-id="${plugin.id}"]`,
	);
}

/** Only the phone sidebar covers the page, and only it is on the action stack. */
function isSidebarOpen(): boolean {
	return acode.require("actionStack").has("sidebar");
}
