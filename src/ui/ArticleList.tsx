import { formatAge } from "../i18n";
import type { NewsState } from "../news/NewsStore";
import type { TopicArticle } from "../news/types";
import ArticleItem from "./ArticleItem";

/** Large pictures break up the text without crowding out the headlines. */
const ARTICLES_BETWEEN_LEADS = 8;

interface ArticleListProps {
	articles: TopicArticle[];
	state: NewsState;
	now: number;
	/** Off when every article comes from the same source. */
	showSource: boolean;
	onOpen: (article: TopicArticle) => void;
	onToggleSaved: (article: TopicArticle) => void;
}

export default function ArticleList({
	articles,
	state,
	now,
	showSource,
	onOpen,
	onToggleSaved,
}: ArticleListProps) {
	const savedIds = new Set(state.saved.map(({ id }) => id));
	const leads = state.showImages ? pickLeads(articles) : null;
	return (
		<ul>
			{articles.map((article) => (
				<ArticleItem
					key={article.id}
					article={article}
					age={formatAge(article.publishedAt, now)}
					isLead={leads?.has(article) ?? false}
					isNew={state.newIds.has(article.id) && !state.readIds.has(article.id)}
					isRead={state.readIds.has(article.id)}
					isSaved={savedIds.has(article.id)}
					showImage={state.showImages}
					updatedAt={state.updatedAt}
					showSource={showSource}
					onOpen={onOpen}
					onToggleSaved={onToggleSaved}
				/>
			))}
		</ul>
	);
}

function pickLeads(articles: TopicArticle[]): Set<TopicArticle> {
	const leads = new Set<TopicArticle>();
	let nextIndex = 0;
	articles.forEach((article, index) => {
		if (index < nextIndex || !article.image) return;
		leads.add(article);
		nextIndex = index + ARTICLES_BETWEEN_LEADS;
	});
	return leads;
}
