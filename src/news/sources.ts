import type { CustomFeed, Source } from "./types";

export const SOURCES: Source[] = [
	source(
		"techcrunch",
		"TechCrunch",
		"tech",
		"https://techcrunch.com/feed/",
		false,
	),
	source(
		"verge",
		"The Verge",
		"tech",
		"https://www.theverge.com/rss/index.xml",
		false,
	),
	source("hacker-news", "Hacker News", "tech", "https://hnrss.org/frontpage"),
	source("openai", "OpenAI", "ai", "https://openai.com/news/rss.xml"),
	source(
		"hugging-face",
		"Hugging Face",
		"ai",
		"https://huggingface.co/blog/feed.xml",
	),
	source(
		"deepmind",
		"Google DeepMind",
		"ai",
		"https://deepmind.google/blog/rss.xml",
	),
	source("github", "GitHub Blog", "software", "https://github.blog/feed/"),
	source("infoq", "InfoQ", "software", "https://feed.infoq.com/"),
	source(
		"stack-overflow",
		"Stack Overflow Blog",
		"software",
		"https://stackoverflow.blog/feed/",
	),
	source("lobsters", "Lobsters", "software", "https://lobste.rs/rss", false),
	source(
		"new-stack",
		"The New Stack",
		"software",
		"https://thenewstack.io/feed/",
	),
	source("dev", "DEV Community", "software", "https://dev.to/feed", false),
	source(
		"nodejs",
		"Node.js",
		"software",
		"https://nodejs.org/en/feed/blog.xml",
	),
	source(
		"python",
		"Python Insider",
		"software",
		"https://blog.python.org/feeds/posts/default",
	),
	source(
		"chrome-developers",
		"Chrome for Developers",
		"software",
		"https://developer.chrome.com/static/blog/feed.xml",
	),
	source(
		"css-tricks",
		"CSS-Tricks",
		"software",
		"https://css-tricks.com/feed/",
	),
	source(
		"android-developers",
		"Android Developers",
		"apps",
		"https://android-developers.googleblog.com/feeds/posts/default",
	),
	source(
		"apple-developer",
		"Apple Developer",
		"apps",
		"https://developer.apple.com/news/rss/news.rss",
	),
	source(
		"kotlin",
		"Kotlin Blog",
		"apps",
		"https://blog.jetbrains.com/kotlin/feed/",
	),
	source("swift", "Swift.org", "apps", "https://www.swift.org/atom.xml"),
	source(
		"ios-dev-weekly",
		"iOS Dev Weekly",
		"apps",
		"https://iosdevweekly.com/issues.rss",
		false,
	),
	source(
		"react-native",
		"React Native",
		"apps",
		"https://reactnative.dev/blog/rss.xml",
	),
	source(
		"the-hacker-news",
		"The Hacker News",
		"security",
		"https://feeds.feedburner.com/TheHackersNews",
	),
	source(
		"krebs",
		"Krebs on Security",
		"security",
		"https://krebsonsecurity.com/feed/",
		false,
	),
];

/** The built-in sources after the feeds that the user added. */
export function getSources(feeds: CustomFeed[]): Source[] {
	return [
		...feeds.map(({ url, name }) => source(url, name, "added", url)),
		...SOURCES,
	];
}

function source(
	id: string,
	name: string,
	topic: Source["topic"],
	url: string,
	enabled = true,
): Source {
	return { id, name, topic, url, enabled };
}
