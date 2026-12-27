import { getStrings } from "../i18n";

interface ToolbarProps {
	/** `null` while the search field is closed. */
	query: string | null;
	onQueryChange: (query: string | null) => void;
	onOpenSettings: () => void;
}

export default function Toolbar({
	query,
	onQueryChange,
	onOpenSettings,
}: ToolbarProps) {
	const strings = getStrings();
	const isSearching = query !== null;

	return (
		<>
			<header>
				<h2>{strings.name}</h2>
				<button
					type="button"
					className="icon search"
					title={strings.search}
					aria-label={strings.search}
					aria-expanded={isSearching}
					onClick={() => onQueryChange(isSearching ? null : "")}
				/>
				<button
					type="button"
					className="icon settings"
					title={strings.settings}
					aria-label={strings.settings}
					onClick={onOpenSettings}
				/>
			</header>
			{isSearching && (
				<input
					type="search"
					enterKeyHint="search"
					value={query}
					placeholder={strings.search}
					aria-label={strings.search}
					// biome-ignore lint/a11y/noAutofocus: the field opens when the user asks to search
					autoFocus
					onChange={(event) => onQueryChange(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") event.currentTarget.blur();
						if (event.key === "Escape") onQueryChange(null);
					}}
				/>
			)}
		</>
	);
}
