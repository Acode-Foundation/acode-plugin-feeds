import { useState } from "react";
import { MIN_IMAGE_WIDTH } from "../news/parseFeed";

interface ArticleImageProps {
	src: string;
	/** A picture that failed is tried again after the next download. */
	updatedAt: number;
}

export default function ArticleImage({ src, updatedAt }: ArticleImageProps) {
	const [isTooSmall, setIsTooSmall] = useState(false);
	const [failedAt, setFailedAt] = useState<number | null>(null);
	if (isTooSmall || failedAt === updatedAt) return null;
	return (
		<img
			src={src}
			alt=""
			loading="lazy"
			decoding="async"
			referrerPolicy="no-referrer"
			onError={() => setFailedAt(updatedAt)}
			onLoad={({ currentTarget }) => {
				if (currentTarget.naturalWidth < MIN_IMAGE_WIDTH) setIsTooSmall(true);
			}}
		/>
	);
}
