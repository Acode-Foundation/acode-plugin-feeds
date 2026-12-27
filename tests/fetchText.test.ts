import { expect, test, vi } from "vitest";
import type { NativeHttpError, NativeHttpResponse } from "../src/host/acode";
import fetchText from "../src/host/fetchText";

test("reads the encoding from the headers, or else from the XML", async () => {
	const text = "Новости";
	const koi8 = [0xee, 0xcf, 0xd7, 0xcf, 0xd3, 0xd4, 0xc9];
	const utf8 = [...new TextEncoder().encode(text)];
	expect(await read("<?xml version='1.0' encoding='koi8-r'?>", koi8)).toBe(
		text,
	);
	expect(await read("", koi8, "application/xml; charset=KOI8-R")).toBe(text);
	expect(await read("", utf8)).toBe(text);
	for (const wrong of ["utf-16", "unknown"])
		expect(await read(`<?xml version="1.0" encoding="${wrong}"?>`, utf8)).toBe(
			text,
		);
	expect(await read("", [0x63, 0x61, 0x66, 0xe9])).toBe("café");
	respond({ data: null });
	expect(await fetchText("https://a.dev/")).toBe("");
});

test("fails instead of waiting forever after a broken redirect", async () => {
	for (const location of ["https://", "http://b.dev/"]) {
		respond(null, { status: 301, headers: { location } });
		await expect(fetchText("http://a.dev/")).rejects.toThrow("301");
	}
});

async function read(start: string, bytes: number[], type = "text/xml") {
	const data = new Uint8Array([...new TextEncoder().encode(start), ...bytes]);
	respond({ data: data.buffer, headers: { "content-type": type } });
	return (await fetchText("https://a.dev/")).slice(start.length);
}

function respond(response: NativeHttpResponse | null, error?: NativeHttpError) {
	const sendRequest = (
		_url: string,
		_options: object,
		success: (response: NativeHttpResponse) => void,
		failure: (error: NativeHttpError) => void,
	) => {
		setTimeout(() => {
			if (response) success(response);
			else if (error) failure(error);
		});
	};
	vi.stubGlobal("cordova", { plugin: { http: { sendRequest } } });
}
