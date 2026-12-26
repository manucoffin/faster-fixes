import type { ComparisonSlug } from "@/app/(public)/_components/comparison-links";
import { comparisonLinks } from "@/app/(public)/_components/comparison-links";
import Link from "next/link";

type VsCrossLinksProps = {
  currentSlug: ComparisonSlug;
};

export function VsCrossLinks({ currentSlug }: VsCrossLinksProps) {
  const others = comparisonLinks.filter((c) => c.slug !== currentSlug);

  return (
    <section className="w-full border-t py-16 md:py-20">
      <div className="container mx-auto px-4">
        <div className="max-w-4xl">
          <p className="mb-4 text-sm text-muted-foreground">
            Compare other tools
          </p>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Also comparing FasterFixes to
          </h2>
          <ul className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-base">
            {others.map((item, i) => (
              <li key={item.slug} className="flex items-center gap-x-6">
                <Link
                  href={item.href}
                  className="text-foreground underline underline-offset-4 hover:no-underline"
                >
                  {item.text}
                </Link>
                {i < others.length - 1 && (
                  <span className="text-muted-foreground" aria-hidden>
                    ·
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
