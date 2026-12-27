/** @returns null for an invalid address, where `new URL` throws */
export default function toUrl(address: string, base?: string): URL | null {
	try {
		return new URL(address, base);
	} catch {
		return null;
	}
}
