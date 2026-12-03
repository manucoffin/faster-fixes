import { featureLinks } from "@/app/(public)/_components/feature-links";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

type FeatureLink = (typeof featureLinks)[number];

type FeatureCardContentProps = {
  feature: FeatureLink;
};

function FeatureCardContent({ feature }: FeatureCardContentProps) {
  return (
    <>
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6",
          feature.iconTileClassName,
          feature.iconClassName,
        )}
      >
        <feature.icon className="size-5" />
      </span>
      <h2 className="mt-6 text-lg font-semibold">{feature.title}</h2>
      <p className="mt-2 leading-relaxed text-pretty text-muted-foreground">
        {feature.description}
      </p>
      {feature.linkLabel && (
        <span className="mt-auto pt-6 text-sm font-medium">
          <span className="underline-offset-4 group-hover:underline">
            {feature.linkLabel}
          </span>
          <ArrowRightIcon className="ml-1.5 inline size-3.5 align-[-0.125em] transition-transform group-hover:translate-x-0.5" />
        </span>
      )}
    </>
  );
}

export function FeatureCards() {
  return (
    <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-2 lg:grid-cols-3">
      {featureLinks.map((feature) => (
        <li
          key={feature.slug}
          id={feature.slug}
          className="flex scroll-mt-24 flex-col bg-background"
        >
          {/* A feature without a page links to its own card: render it as plain content. */}
          {feature.linkLabel ? (
            <Link
              href={feature.href}
              className="group flex flex-1 flex-col p-6 transition-colors outline-none hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset md:p-8"
            >
              <FeatureCardContent feature={feature} />
            </Link>
          ) : (
            <div className="flex flex-1 flex-col p-6 md:p-8">
              <FeatureCardContent feature={feature} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
