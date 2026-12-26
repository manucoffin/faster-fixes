import type { ComparisonSlug } from "@/app/(public)/_components/comparison-links";
import { comparisonLinks } from "@/app/(public)/_components/comparison-links";
import { SectionIntro } from "@/app/(public)/_components/section-intro";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

const descriptions: Record<ComparisonSlug, string> = {
  bugherd: "Visual client QA with sticky-note pins on live sites.",
  "marker-io": "Bug reporting that pipes into Jira, Linear, and Asana.",
  usersnap: "End-user feedback with in-app surveys and public roadmaps.",
  userback: "Annotated video and session replay for product teams.",
  atarim: "Visual collaboration for WordPress agencies.",
  gleap: "All-in-one customer support platform with an AI chatbot.",
  ruttl: "Per-seat visual feedback with a Chrome-extension requirement.",
  "markup-io":
    "Design review tool that hiked prices 172% and removed its free plan.",
};

export function ComparisonsSection() {
  return (
    <section className="w-full border-t py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionIntro
          eyebrow="Comparisons"
          title="Switching from another tool?"
        >
          See how FasterFixes compares to the tools you might be using today.
        </SectionIntro>

        <ul className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {comparisonLinks.map((item) => (
            <li key={item.slug}>
              <Link
                href={item.href}
                className="group flex h-full flex-col rounded-xl border bg-muted/30 p-6 transition-colors hover:border-foreground"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-semibold text-foreground">
                    {item.text}
                  </span>
                  <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {descriptions[item.slug]}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
