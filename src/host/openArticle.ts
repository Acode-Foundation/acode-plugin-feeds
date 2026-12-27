export default function openArticle(url: string): Promise<void> {
	return new Promise((resolve, reject) => {
		cordova.exec(
			() => resolve(),
			(message) => reject(new Error(message)),
			"CustomTabs",
			"open",
			[addCampaign(url), { showTitle: true, toolbarColor: getToolbarColor() }],
		);
	});
}

/** Lets publishers see in their analytics that the visit came from Acode. */
function addCampaign(articleUrl: string): string {
	const url = new URL(articleUrl);
	// Not searchParams: that rewrites addresses such as "?/archives/1-title.html".
	const query = url.search
		.slice(1)
		.split("&")
		.filter((part) => part && !/^utm_(?:source|medium)=/.test(part));
	url.search = [...query, "utm_source=acode", "utm_medium=referral"].join("&");
	return url.href;
}

/** Android accepts only hex colors, while Acode themes may use any CSS color. */
function getToolbarColor(): string | undefined {
	const color = getComputedStyle(document.documentElement)
		.getPropertyValue("--primary-color")
		.trim();
	const context = document.createElement("canvas").getContext("2d");
	if (!color || !context) return undefined;
	context.fillStyle = color;
	const hex = String(context.fillStyle);
	return hex.startsWith("#") ? hex : undefined;
}
