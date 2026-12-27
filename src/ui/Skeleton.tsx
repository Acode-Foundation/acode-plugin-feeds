const ROWS = ["a", "b", "c", "d", "e", "f", "g", "h"];

/** Has the shape of the list, so that little moves when the headlines arrive. */
export default function Skeleton() {
	return (
		<ul className="skeleton" aria-hidden="true">
			{ROWS.map((row) => (
				<li key={row} className="article">
					<span />
					<span />
					<span />
				</li>
			))}
		</ul>
	);
}
