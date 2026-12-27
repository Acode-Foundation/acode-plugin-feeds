import { getStrings } from "../i18n";
import type { Topic } from "../news/types";
import { BookmarkIcon } from "./icons";

export type Tab = Topic | "all" | "saved";

interface TopicTabsProps {
	tabs: Tab[];
	selected: Tab;
	onSelect: (tab: Tab) => void;
}

export default function TopicTabs({
	tabs,
	selected,
	onSelect,
}: TopicTabsProps) {
	return (
		// Acode's sidebar only allows touch scrolling inside ".scroll" elements.
		<div className="topics scroll">
			{tabs.map((tab) => (
				<button
					type="button"
					key={tab}
					aria-pressed={tab === selected}
					onClick={(event) => {
						onSelect(tab);
						event.currentTarget.scrollIntoView({
							behavior: "smooth",
							block: "nearest",
							inline: "center",
						});
					}}
				>
					{tab === "saved" && <BookmarkIcon filled />}
					{getStrings()[tab]}
				</button>
			))}
		</div>
	);
}
