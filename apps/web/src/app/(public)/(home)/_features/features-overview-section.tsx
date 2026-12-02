import { featureLinks } from "@/app/(public)/_components/feature-links";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowRightIcon, MousePointer2Icon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

// The heading's dashed box is the widget's area Selection, with its cursor.
function AreaSelection() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -inset-x-2 -inset-y-0.5"
    >
      <span className="absolute inset-0 rounded-sm border-2 border-dashed border-primary/70 bg-primary/5" />
      <span className="absolute top-full left-full">
        <MousePointer2Icon className="size-5 -translate-x-1 -translate-y-1 fill-foreground text-background md:size-6" />
      </span>
    </span>
  );
}

export function FeaturesOverviewSection() {
  return (
    <section
      id="features"
      className="w-full scroll-mt-16 pt-8 pb-16 md:pt-12 md:pb-24"
    >
      <div className="container mx-auto grid grid-cols-1 gap-10 px-4 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div className="flex flex-col items-start lg:pt-4">
          <h2 className="text-3xl font-bold text-balance md:text-4xl">
            More than an{" "}
            <span className="relative inline-block whitespace-nowrap">
              annotation tool.
              <AreaSelection />
            </span>
          </h2>
          <p className="mt-5 max-w-md text-lg text-muted-foreground md:text-xl">
            Everything you need to collect client feedback, triage it and ship
            the fix.
          </p>
          <Link
            href={"/features" as Route}
            className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4 hover:no-underline"
          >
            Explore all features
            <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <ul className="divide-y border-y">
          {featureLinks.map((feature) => (
            <li key={feature.slug}>
              <Link
                href={feature.href}
                className="group -mx-3 flex items-center gap-4 rounded-md px-3 py-5 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 md:gap-5"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6 md:size-11",
                    feature.iconTileClassName,
                    feature.iconClassName,
                  )}
                >
                  <feature.icon className="size-5" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <h3 className="text-base font-semibold md:text-lg">
                    {feature.navLabel ?? feature.title}
                  </h3>
                  <span className="text-muted-foreground">
                    {feature.summary}
                  </span>
                </span>
                <ArrowRightIcon className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
