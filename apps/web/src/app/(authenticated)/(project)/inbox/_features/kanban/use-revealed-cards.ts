import { useCallback, useState } from "react";

const CARDS_PER_REVEAL = 50;

/**
 * The first cards of a column, with more revealed as the sentinel under them
 * nears the viewport: a Project can hold thousands of Feedback, and mounting
 * every card at once freezes the page.
 */
export function useRevealedCards<T>(items: T[]) {
  const [limit, setLimit] = useState(CARDS_PER_REVEAL);

  // An observer reports changes only. A new callback per limit observes the
  // sentinel again, so one still in reach after a reveal reveals more.
  const sentinelRef = useCallback(
    (sentinel: HTMLElement | null) => {
      if (!sentinel) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some(({ isIntersecting }) => isIntersecting)) {
            setLimit(limit + CARDS_PER_REVEAL);
          }
        },
        { rootMargin: "1000px 0px" },
      );
      observer.observe(sentinel);
      return () => observer.disconnect();
    },
    [limit],
  );

  return {
    revealed: items.slice(0, limit),
    hasMore: items.length > limit,
    sentinelRef,
  };
}
