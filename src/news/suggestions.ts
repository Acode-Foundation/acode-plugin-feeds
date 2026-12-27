export interface Suggestion {
	name: string;
	url: string;
	/** Subjects to find it by, besides its name and address. */
	keywords: string;
}

/** Feeds to pick from when adding one. Unlike the sources, none is on by itself. */
export const SUGGESTIONS: Suggestion[] = [
	suggest(
		"Smashing Magazine",
		"https://www.smashingmagazine.com/feed/",
		"web css design frontend",
	),
	suggest(
		"web.dev",
		"https://web.dev/static/blog/feed.xml",
		"chrome css frontend",
	),
	suggest("WebKit", "https://webkit.org/feed/", "web safari css ios frontend"),
	suggest("React", "https://react.dev/rss.xml", "web javascript frontend"),
	suggest(
		"Josh Comeau",
		"https://www.joshwcomeau.com/rss.xml",
		"web css react javascript frontend",
	),
	suggest(
		"TypeScript",
		"https://devblogs.microsoft.com/typescript/feed/",
		"javascript web",
	),
	suggest("Rust", "https://blog.rust-lang.org/feed.xml", "language"),
	suggest("Go", "https://go.dev/blog/feed.atom", "golang language"),
	suggest("PHP", "https://www.php.net/feed.atom", "web backend language"),
	suggest("Real Python", "https://realpython.com/atom.xml", "language"),
	suggest(
		"JavaScript Weekly",
		"https://javascriptweekly.com/rss/",
		"web newsletter",
	),
	suggest(
		"Node Weekly",
		"https://nodeweekly.com/rss/",
		"node.js javascript backend newsletter",
	),
	suggest(
		"Frontend Focus",
		"https://frontendfoc.us/rss/",
		"web css html newsletter",
	),
	suggest("PyCoder’s Weekly", "https://pycoders.com/feed", "python newsletter"),
	suggest("ProAndroidDev", "https://proandroiddev.com/feed", "kotlin apps"),
	suggest(
		"Martin Fowler",
		"https://martinfowler.com/feed.atom",
		"architecture engineering",
	),
	suggest(
		"Cloudflare",
		"https://blog.cloudflare.com/rss/",
		"engineering network security",
	),
	suggest(
		"Netflix Tech Blog",
		"https://netflixtechblog.com/feed",
		"engineering",
	),
	suggest(
		"Engineering at Meta",
		"https://engineering.fb.com/feed/",
		"facebook",
	),
	suggest(
		"GitHub Changelog",
		"https://github.blog/changelog/feed/",
		"git tools",
	),
	suggest(
		"Simon Willison",
		"https://simonwillison.net/atom/everything/",
		"ai llm python",
	),
	suggest(
		"Schneier on Security",
		"https://www.schneier.com/feed/atom/",
		"privacy",
	),
	suggest("Troy Hunt", "https://www.troyhunt.com/rss/", "security privacy"),
	suggest(
		"CISA advisories",
		"https://www.cisa.gov/cybersecurity-advisories/all.xml",
		"security vulnerabilities",
	),
	suggest("Best of Hacker News", "https://hnrss.org/best", "tech startups"),
	suggest("LWN", "https://lwn.net/headlines/rss", "linux kernel open source"),
	suggest("It’s FOSS", "https://itsfoss.com/rss/", "linux open source"),
	suggest(
		"OMG! Ubuntu",
		"https://www.omgubuntu.co.uk/feed",
		"linux open source",
	),
	suggest("NASA", "https://www.nasa.gov/feed/", "space science"),
	suggest("xkcd", "https://xkcd.com/atom.xml", "comic fun science"),
];

function suggest(name: string, url: string, keywords: string): Suggestion {
	return { name, url, keywords };
}
