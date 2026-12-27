interface BookmarkIconProps {
	filled?: boolean;
}

export function BookmarkIcon({ filled = false }: BookmarkIconProps) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill={filled ? "currentColor" : "none"}
			stroke="currentColor"
			strokeWidth="2"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d="M6 4h12v16l-6-4.500L6 20z" />
		</svg>
	);
}
