import type { ReactNode } from "react";
import { VsHero } from "../../vs/_features/vs-hero";

export const ALTERNATIVES_ANCHORS = {
  compare: "compare",
  pick: "pick-by-need",
  reviews: "reviews",
  faq: "faq",
} as const;

const jumpLinks = [
  { id: ALTERNATIVES_ANCHORS.compare, label: "Compare" },
  { id: ALTERNATIVES_ANCHORS.pick, label: "Pick by need" },
  { id: ALTERNATIVES_ANCHORS.reviews, label: "Reviews" },
  { id: ALTERNATIVES_ANCHORS.faq, label: "FAQ" },
];

type AlternativesHeroProps = {
  breadcrumbLabel: string;
  title: ReactNode;
  description: ReactNode;
  toolCount: number;
  pricingCheckedOn: string;
};

export function AlternativesHero({
  breadcrumbLabel,
  title,
  description,
  toolCount,
  pricingCheckedOn,
}: AlternativesHeroProps) {
  return (
    <VsHero
      breadcrumbLabel={breadcrumbLabel}
      eyebrow={`${toolCount} alternatives · Pricing checked ${pricingCheckedOn}`}
      title={title}
      description={description}
      actions={
        <nav aria-label="On this page">
          <ul className="flex flex-wrap gap-2">
            {jumpLinks.map((link) => (
              <li key={link.id}>
                <a
                  href={`#${link.id}`}
                  className="inline-flex rounded-full border bg-background px-4 py-2 text-sm text-foreground transition-colors hover:bg-muted"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      }
    />
  );
}
