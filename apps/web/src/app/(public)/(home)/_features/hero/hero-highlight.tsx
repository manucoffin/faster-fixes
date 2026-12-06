import type { ReactNode } from "react";

const highlightStyles = `
@keyframes hero-highlight-draw {
  from { clip-path: inset(0 100% 0 0); }
  to { clip-path: inset(0 0 0 0); }
}
.hero-highlight-draw { animation: hero-highlight-draw 700ms cubic-bezier(0.65, 0, 0.35, 1) 300ms both; }
@media (prefers-reduced-motion: reduce) {
  .hero-highlight-draw { animation: none; }
}
`;

type HeroHighlightProps = {
  children: ReactNode;
};

// A marker stroke behind the lower half of the words, drawn once on load.
export function HeroHighlight({ children }: HeroHighlightProps) {
  return (
    <span className="relative inline-block">
      <style>{highlightStyles}</style>
      <span
        aria-hidden="true"
        className="hero-highlight-draw absolute inset-x-[-0.08em] top-[0.52em] bottom-[0.02em] -z-10 -skew-x-6 rounded-[0.08em] bg-primary/30 dark:bg-primary/50"
      />
      {children}
    </span>
  );
}
