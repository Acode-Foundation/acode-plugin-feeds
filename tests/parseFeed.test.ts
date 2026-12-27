import { expect, test } from "vitest";
import parseFeed from "../src/news/parseFeed";
import { rss } from "./helpers";

function parse(xml: string, sourceName: string) {
	return parseFeed(xml, sourceName, "https://a.dev/blog/feed.xml");
}

function atom(entry: string, attributes = "") {
	return `<feed xmlns="http://www.w3.org/2005/Atom" ${attributes}><entry>${entry}</entry></feed>`;
}

test("reads RSS items, newest first", () => {
	const articles = parse(
		rss(
			{ title: "Old", link: "https://a.dev/old", date: new Date(1000) },
			{ title: "New", link: "https://a.dev/new", date: new Date(5000) },
		),
		"A",
	);
	expect(articles.map(({ title }) => title)).toEqual(["New", "Old"]);
	expect(articles[0]).toMatchObject({ source: "A", publishedAt: 5000 });
});

test("reads Atom entries and prefers the alternate link", () => {
	const [article] = parse(
		`<feed xmlns="http://www.w3.org/2005/Atom"><entry><title type="html">Hi &amp;#8217;s</title>
		<link rel="replies" href="https://a.dev/replies"/><link rel="alternate" href="https://a.dev/post"/>
		<published>2026-12-01T00:00:00Z</published></entry></feed>`,
		"A",
	);
	expect(article).toMatchObject({ title: "Hi ’s", url: "https://a.dev/post" });
});

test("removes inline markup but keeps code-like text", () => {
	const [article] = parse(
		rss({ title: "<em>Why</em> Vec<T> &amp; you", link: "https://a.dev/1" }),
		"A",
	);
	expect(article.title).toBe("Why Vec<T> & you");
});

test("uses the publisher named by Google News", () => {
	const [article] = parse(
		`<rss><channel><item><title>Big news - The Paper</title><link>https://news.google.com/x</link>
		<pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate><source url="https://p.com">The Paper</source></item></channel></rss>`,
		"Google News",
	);
	expect(article).toMatchObject({ title: "Big news", source: "The Paper" });
});

test("gives tracked and untracked links the same id", () => {
	const [first, second] = ["https://a.dev/1/?utm_source=rss", "https://a.dev/1"]
		.map((link) => parse(rss({ title: "A", link }), "A"))
		.map(([{ id }]) => id);
	expect(first).toBe(second);
});

test("resolves relative links like a browser", () => {
	const entry = `<title>Hi</title><link href="post/1"/><updated>2026-12-01T00:00:00Z</updated>`;
	const [{ url }] = parse(atom(entry), "A");
	expect(url).toBe("https://a.dev/blog/post/1");
	const [based] = parse(atom(entry, 'xml:base="https://b.dev/x/"'), "A");
	expect(based.url).toBe("https://b.dev/x/post/1");
	const guidOnly = `<rss><item><title>A</title><guid isPermaLink="false">42</guid><pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate></item></rss>`;
	expect(parse(guidOnly, "A")).toEqual([]);
});

test("keeps entries with the same link apart, and known ones known", () => {
	const link = "https://a.dev/";
	const items = [3, 2, 1].map((day) => ({
		title: `Release ${day}`,
		link,
		date: new Date(day * 1000),
	}));
	const ids = (count: number) =>
		parse(rss(...items.slice(-count)), "A").map(({ id }) => id);
	expect(new Set(ids(3)).size).toBe(3);
	expect(ids(3).slice(1)).toEqual(ids(2));
	expect(ids(2).slice(1)).toEqual(ids(1));
	expect(parse(rss(items[0], items[0]), "A")).toHaveLength(1);
});

test("ignores a malformed picture and empty elements", () => {
	const enclosure = `<enclosure type="image/png" url="https://a b.dev/wp-content/uploads/x.png"/>`;
	const xml = rss({ title: "A", link: "https://a.dev/1" });
	const [article] = parse(xml.replace("<item>", `<item>${enclosure}`), "A");
	expect(article).toMatchObject({ title: "A", image: undefined });

	const [entry] = parse(
		atom(`<title>Hi</title><link href="https://a.dev/1"/><published/><updated>2026-12-01T00:00:00Z</updated>
			<content/><summary>&lt;img src="https://p.dev/a.png"&gt;</summary>`),
		"A",
	);
	expect(entry.image).toBe("https://p.dev/a.png");
});

test("skips unsafe links and rejects pages that are not feeds", () => {
	expect(
		parse(rss({ title: "Bad", link: "javascript:alert(1)" }), "A"),
	).toEqual([]);
	expect(() => parse("<html><p>Sign in</html>", "A")).toThrow();
});

test("finds an image in media tags or the article text", () => {
	const findImage = (content: string) =>
		parse(
			`<rss xmlns:media="http://search.yahoo.com/mrss/"><item><title>A</title><link>https://a.dev/1</link>
			<pubDate>Tue, 01 Dec 2026 00:00:00 GMT</pubDate>${content}</item></rss>`,
			"A",
		)[0].image;
	expect(findImage('<media:thumbnail url="https://a.dev/t.jpg"/>')).toBe(
		"https://a.dev/t.jpg",
	);
	expect(
		findImage('<enclosure type="audio/mpeg" url="https://a.dev/a.mp3"/>'),
	).toBeUndefined();
	expect(
		findImage(
			'<description><![CDATA[<img src="https://a.dev/p.gif" width="1"><img alt="" src="https://a.dev/b.png?a=1&amp;b=2">]]></description>',
		),
	).toBe("https://a.dev/b.png?a=1&b=2");
});

test("keeps entries that link to anchors on one page apart", () => {
	const ids = parse(
		rss(
			{ title: "2.0", link: "https://a.dev/changes#2.0" },
			{ title: "1.0", link: "https://a.dev/changes#1.0" },
		),
		"A",
	).map(({ id }) => id);
	expect(new Set(ids).size).toBe(2);
});

function describe(title: string, content: string) {
	const post = rss({ title, link: "https://m.dev/1" }).replace(
		"<item>",
		`<item><description><![CDATA[${content}]]></description>`,
	);
	return parse(post, "M")[0].title;
}

test("shows the start of a post without a title", () => {
	expect(describe("", '<p>Hello <a href="#">you</a>.</p><p>More</p>')).toBe(
		"Hello you.",
	);
	const long = describe("", "word ".repeat(50));
	expect(long).toMatch(/^word .*word…$/);
	expect(long.length).toBeLessThanOrEqual(81);
});

test("describes a post whose title is only a date", () => {
	const content = "<h2>BigQuery</h2><h3>Feature</h3><p>Faster joins.</p>";
	for (const title of ["December 26, 2026", "Sat, 26 Dec 2026", "2026-12-26"])
		expect(describe(title, content)).toBe("BigQuery: Faster joins.");
	for (const title of [
		"2.4.0",
		"May I?",
		"JUnit 6.1.0",
		"MariaDB 12.1.2",
		"Update December 26, 2026",
	])
		expect(describe(title, content)).toBe(title);
	expect(describe("December 26, 2026", "")).toBe("December 26, 2026");
});

test("prefers the preview of a heavy picture", () => {
	const [{ image }] = parse(
		rss({ title: "A", link: "https://m.dev/1" })
			.replace("<rss>", '<rss xmlns:media="http://search.yahoo.com/mrss/">')
			.replace(
				"<item>",
				'<item><media:content url="https://m.dev/big.jpg" type="image/jpeg" fileSize="1145074"><media:thumbnail url="https://m.dev/small.jpg"/></media:content>',
			),
		"M",
	);
	expect(image).toBe("https://m.dev/small.jpg");
});

test("keeps excerpts readable for microblogs and languages without spaces", () => {
	expect(describe("", "<p>One<br>Two</p>")).toBe("One Two");
	expect(
		describe("", '<p class="quote-inline">RE: https://a.dev</p><p>Mine</p>'),
	).toBe("Mine");
	expect(
		describe("", "Sky [contains quote post or other embedded content]"),
	).toBe("Sky");
	expect(describe("", "Look https://a.dev/long?x=1 here")).toBe("Look here");
	expect(describe("", "https://a.dev/")).toBe("https://a.dev/");
	expect(describe("", `今日 ${"話".repeat(200)}`)).toHaveLength(81);
});

test("ignores pictures that the feed declares as small", () => {
	const [{ image }] = parse(
		rss({ title: "A", link: "https://m.dev/1" })
			.replace("<rss>", '<rss xmlns:media="http://search.yahoo.com/mrss/">')
			.replace(
				"<item>",
				'<item><media:thumbnail width="30" url="https://m.dev/avatar.png"/>',
			),
		"M",
	);
	expect(image).toBeUndefined();
});
