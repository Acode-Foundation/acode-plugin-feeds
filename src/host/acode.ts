export interface SettingsItem {
	key: string;
	text: string;
	info?: string;
	category?: string;
	checkbox?: boolean;
	chevron?: boolean;
	value?: string | number;
	select?: [string, string][];
	valueText?: (value: string) => string;
}

export interface SettingsPage {
	show(): void;
	setTitle(title: string): void;
	getListElement(): HTMLElement;
}

interface SettingsModule {
	value: Record<string, unknown>;
	uiSettings: Record<string, SettingsPage | undefined>;
	update(showToast: boolean): Promise<void>;
	on(event: string, callback: () => void): void;
	off(event: string, callback: () => void): void;
}

interface SidebarModule {
	add(
		icon: string,
		id: string,
		title: string,
		init: (container: HTMLElement) => void,
		prepend: boolean,
	): void;
	remove(id: string): void;
}

export interface Hint {
	value: string;
	/** HTML */
	text: string;
}

interface HostModules {
	settings: SettingsModule;
	sidebarApps: SidebarModule;
	actionStack: {
		has(id: string): boolean;
		get(id: string): { action(): void } | undefined;
	};
	toast: (message: string) => void;
	loader: { create(title: string, message: string): void; destroy(): void };
	palette: (
		getHints: (modification: unknown, query?: string) => Hint[],
		onSelect: (value: string) => void,
		placeholder: string,
		onRemove: () => void,
		options: { dynamic?: boolean },
	) => void;
	confirm: (
		title: string,
		message: string,
		isHtml: boolean,
		options: { danger?: boolean },
	) => Promise<boolean>;
}

interface Acode {
	require<Name extends keyof HostModules>(name: Name): HostModules[Name];
	exec(command: string): unknown;
	addIcon(name: string, src: string, options?: { monochrome?: boolean }): void;
	pushNotification(
		title: string,
		message: string,
		options?: { icon?: string; action?: () => void },
	): void;
	setPluginInit(
		id: string,
		init: () => void,
		settings: {
			list: SettingsItem[];
			cb: (key: string, value: unknown) => void;
		},
	): void;
	setPluginUnmount(id: string, unmount: () => void): void;
}

type NativeExec = (
	success: () => void,
	failure: (message: string) => void,
	service: string,
	action: string,
	args: unknown[],
) => void;

export interface NativeHttpResponse {
	/** Null when the response is empty. */
	data: ArrayBuffer | null;
	url?: string;
	headers?: Record<string, string>;
}

export interface NativeHttpError {
	status: number;
	error?: string;
	headers?: Record<string, string>;
}

interface NativeHttp {
	sendRequest(
		url: string,
		options: { method: "get"; responseType: "arraybuffer"; timeout: number },
		success: (response: NativeHttpResponse) => void,
		failure: (response: NativeHttpError) => void,
	): void;
}

declare global {
	var acode: Acode;
	var cordova: { exec: NativeExec; plugin: { http: NativeHttp } };
}
