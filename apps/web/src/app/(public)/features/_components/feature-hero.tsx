import { signupUrl } from "@/app/_constants/routes";
import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { HeroDotBackground } from "../../(home)/_features/hero/hero-dot-background.client";
import { FeatureBreadcrumb } from "./feature-breadcrumb";

type FeatureHeroProps = {
  breadcrumbLabel: string;
  title: string;
  docsHref?: `/docs/${string}`;
  // The illustration.
  children: ReactNode;
};

export function FeatureHero({
  breadcrumbLabel,
  title,
  docsHref = "/docs/widget/overview",
  children,
}: FeatureHeroProps) {
  return (
    <HeroDotBackground>
      <section className="w-full pt-8 pb-20 md:pb-24">
        <div className="container mx-auto px-4">
          <FeatureBreadcrumb label={breadcrumbLabel} />

          <div className="mt-12 grid grid-cols-1 items-center gap-12 md:mt-16 lg:grid-cols-2 lg:gap-16">
            <div className="flex flex-col items-start">
              <h1 className="max-w-xl text-4xl leading-tight font-normal tracking-tight text-balance md:text-5xl lg:text-6xl">
                {title}
              </h1>

              <div className="mt-10 flex flex-col gap-4 sm:flex-row">
                <Button asChild size="lg">
                  <Link href={signupUrl}>
                    Get Started Free
                    <ArrowRightIcon />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href={docsHref}>Read the docs</Link>
                </Button>
              </div>
            </div>

            {children}
          </div>
        </div>
      </section>
    </HeroDotBackground>
  );
}
