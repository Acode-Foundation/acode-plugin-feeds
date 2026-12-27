export const TOPICS = ["tech", "ai", "software", "apps", "security"] as const;

/** "added" holds the feeds that the user added. */
export type Topic = (typeof TOPICS)[number] | "added";

export interface Source {
	id: string;
	name: string;
	topic: Topic;
	url: string;
	enabled: boolean;
}

export interface CustomFeed {
	url: string;
	name: string;
}

export interface Article {
	id: string;
	title: string;
	url: string;
	source: string;
	publishedAt: number;
	image?: string;
}

export interface TopicArticle extends Article {
	topics: Topic[];
}
