import { useEffect, useRef, useState } from "react";

// True once the element has come within `rootMargin` of the viewport, and stays
// true after that, so a below-the-fold section fetches only when the visitor scrolls
// near it instead of competing with the hero on page load. Without
// IntersectionObserver it reports true straight away.
export function useInView<T extends Element>(rootMargin = "300px") {
	const ref = useRef<T>(null);
	const [inView, setInView] = useState(false);

	useEffect(() => {
		if (inView) return;
		const el = ref.current;
		if (!el || typeof IntersectionObserver === "undefined") {
			setInView(true);
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					setInView(true);
					observer.disconnect();
				}
			},
			{ rootMargin },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, [inView, rootMargin]);

	return { ref, inView };
}
