import { formatAge, getStrings } from "../i18n";
import type { NewsState } from "../news/NewsStore";

interface FailureRowProps {
	/** Whether other sources did load. */
	isPartial: boolean;
	hasArticles: boolean;
	onRetry: () => void;
}

export function FailureRow({
	isPartial,
	hasArticles,
	onRetry,
}: FailureRowProps) {
	const strings = getStrings();
	return (
		<div className={hasArticles ? "status" : "message"} role="status">
			<span>{isPartial ? strings.partial : strings.failed}</span>{" "}
			<button type="button" className="retry" onClick={onRetry}>
				{strings.retry}
			</button>
		</div>
	);
}

/** Tells how fresh the headlines are. */
export function UpdatedRow({ state, now }: { state: NewsState; now: number }) {
	return (
		<p className="status" role="status">
			{getStatus(state, now)}
		</p>
	);
}

function getStatus(state: NewsState, now: number): string {
	const strings = getStrings();
	if (state.refreshing || !state.updatedAt) return strings.loading;
	return strings.updated.replace("{time}", formatAge(state.updatedAt, now));
}
