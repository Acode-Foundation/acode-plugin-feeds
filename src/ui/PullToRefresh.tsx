import {
	type ReactNode,
	type Ref,
	type TouchEvent,
	useRef,
	useState,
} from "react";

const TRIGGER_DISTANCE = 56;
/** Keeps the spinner in view until the refresh ends. */
const REFRESHING_DISTANCE = 48;
const MAX_DISTANCE = 80;
/** Makes the content follow the finger with some resistance. */
const RESISTANCE = 0.5;

interface PullToRefreshProps {
	ref: Ref<HTMLDivElement>;
	disabled: boolean;
	onRefresh: () => Promise<void>;
	onScroll: (scrollTop: number) => void;
	children: ReactNode;
}

export default function PullToRefresh({
	ref,
	disabled,
	onRefresh,
	onScroll,
	children,
}: PullToRefreshProps) {
	const startRef = useRef<{ x: number; y: number } | null>(null);
	const [distance, setDistance] = useState(0);
	const [isRefreshing, setIsRefreshing] = useState(false);
	const isReady = distance >= TRIGGER_DISTANCE;

	return (
		// Acode's sidebar only allows touch scrolling inside ".scroll" elements.
		<div
			className="articles scroll"
			ref={ref}
			onScroll={(event) => onScroll(event.currentTarget.scrollTop)}
			onTouchStart={start}
			onTouchMove={move}
			onTouchEnd={end}
			onTouchCancel={end}
		>
			<div
				className={`pull ${distance ? "pulling" : ""}`}
				style={{ height: isRefreshing ? REFRESHING_DISTANCE : distance }}
				aria-hidden="true"
			>
				<span
					className={`icon refresh ${isRefreshing ? "refreshing" : ""} ${isReady ? "ready" : ""}`}
					style={
						isRefreshing
							? undefined
							: { transform: `rotate(${distance * 4}deg)` }
					}
				/>
			</div>
			{children}
		</div>
	);

	function start(event: TouchEvent<HTMLDivElement>) {
		const { clientX, clientY } = event.touches[0];
		startRef.current =
			!disabled && event.currentTarget.scrollTop <= 0
				? { x: clientX, y: clientY }
				: null;
	}

	function move(event: TouchEvent<HTMLDivElement>) {
		if (!startRef.current) return;
		const { clientX, clientY } = event.touches[0];
		const pulled = clientY - startRef.current.y;
		const isSideways =
			Math.abs(clientX - startRef.current.x) > Math.abs(pulled);
		if (!distance && (isSideways || pulled < 0)) {
			startRef.current = null;
			return;
		}
		setDistance(Math.min(Math.max(pulled * RESISTANCE, 0), MAX_DISTANCE));
	}

	async function end() {
		startRef.current = null;
		setDistance(0);
		if (!isReady) return;
		setIsRefreshing(true);
		try {
			await onRefresh();
		} finally {
			setIsRefreshing(false);
		}
	}
}
