import { vi } from "vitest";

export const settings = {
	value: { lang: "en-us" } as Record<string, unknown>,
	uiSettings: {},
	update: vi.fn(async () => {}),
	on: vi.fn(),
	off: vi.fn(),
};

export const pushNotification = vi.fn();

vi.stubGlobal("acode", {
	require: () => settings,
	pushNotification,
});

export function rss(...items: { title: string; link: string; date?: Date }[]) {
	return `<?xml version="1.0"?><rss><channel><title>Feed</title>${items
		.map(
			({ title, link, date = new Date() }) =>
				`<item><title><![CDATA[${title}]]></title><link>${link}</link><pubDate>${date.toUTCString()}</pubDate></item>`,
		)
		.join("")}</channel></rss>`;
}
