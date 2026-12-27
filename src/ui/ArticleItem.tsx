import { getStrings } from "../i18n";
import type { TopicArticle } from "../news/types";
import ArticleImage from "./ArticleImage";
import { BookmarkIcon } from "./icons";

interface ArticleItemProps {
	article: TopicArticle;
	age: string;
	isLead: boolean;
	isNew: boolean;
	isRead: boolean;
	isSaved: boolean;
	showImage: boolean;
	updatedAt: number;
	showSource: boolean;
	onOpen: (article: TopicArticle) => void;
	onToggleSaved: (article: TopicArticle) => void;
}

export default function ArticleItem({
	article,
	age,
	isLead,
	isNew,
	isRead,
	isSaved,
	showImage,
	updatedAt,
	showSource,
	onOpen,
	onToggleSaved,
}: ArticleItemProps) {
	const strings = getStrings();
	const saveLabel = isSaved ? strings.unsave : strings.save;
	const className = ["article", isLead && "lead", isRead && "read"]
		.filter(Boolean)
		.join(" ");

	return (
		<li className={className}>
			{showImage && article.image && (
				<ArticleImage
					key={article.image}
					src={article.image}
					updatedAt={updatedAt}
				/>
			)}
			<button type="button" className="open" onClick={() => onOpen(article)}>
				<span className="title" dir="auto">
					{article.title}
				</span>
			</button>
			<div className="details">
				{isNew && <span className="new" role="img" aria-label={strings.new} />}
				{showSource && <bdi className="source">{article.source}</bdi>}
				<span className="age">{age}</span>
				<button
					type="button"
					className="save"
					title={saveLabel}
					aria-label={saveLabel}
					aria-pressed={isSaved}
					onClick={() => onToggleSaved(article)}
				>
					<BookmarkIcon filled={isSaved} />
				</button>
			</div>
		</li>
	);
}
