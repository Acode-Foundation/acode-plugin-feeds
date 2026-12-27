import toUrl from "../toUrl";
import type { NativeHttpError, NativeHttpResponse } from "./acode";

const TIMEOUT_SECONDS = 20;
/** Some files claim UTF-16, which they cannot be when this can read it. */
const XML_ENCODING = /<\?xml[^>]*?\sencoding\s*=\s*["'](?!utf-16)([^"']+)/i;

export interface Page {
	/** The address after redirects. */
	url: string;
	text: string;
}

type Result =
	({ isOk: true } & NativeHttpResponse) | ({ isOk: false } & NativeHttpError);

export default async function fetchText(url: string): Promise<string> {
	return (await fetchPage(url)).text;
}

export async function fetchPage(url: string): Promise<Page> {
	const result = await request(url);
	if (result.isOk) return { url: result.url || url, text: decode(result) };
	const secureUrl = getSecureRedirect(url, result);
	if (secureUrl) return fetchPage(secureUrl);
	throw new Error(`${url}: ${result.status} ${result.error ?? ""}`);
}

/** Feeds rarely send CORS headers, so they need Acode's native HTTP client. */
function request(url: string): Promise<Result> {
	return new Promise((resolve) => {
		cordova.plugin.http.sendRequest(
			url,
			{ method: "get", responseType: "arraybuffer", timeout: TIMEOUT_SECONDS },
			(response) => resolve({ isOk: true, ...response }),
			(error) => resolve({ isOk: false, ...error }),
		);
	});
}

/** The native client knows only the encoding in the headers, not the one in the XML. */
function decode({ data, headers }: NativeHttpResponse): string {
	if (!data) return "";
	const start = new TextDecoder("latin1").decode(data.slice(0, 200));
	const encoding =
		/charset=["']?([^\s;"']+)/i.exec(headers?.["content-type"] ?? "")?.[1] ??
		XML_ENCODING.exec(start)?.[1];
	try {
		return new TextDecoder(encoding, { fatal: !encoding }).decode(data);
	} catch {
		// Either an unknown encoding, or none was given and it is not UTF-8.
		return new TextDecoder(encoding ? "utf-8" : "latin1").decode(data);
	}
}

/** Android follows redirects, except from http to https. */
function getSecureRedirect(
	url: string,
	{ status, headers }: NativeHttpError,
): string | null {
	const isRedirect = status >= 300 && status < 400;
	if (!isRedirect || !url.startsWith("http:") || !headers?.location)
		return null;
	const target = toUrl(headers.location, url);
	return target?.protocol === "https:" ? target.href : null;
}
