import { signupUrl } from "@/app/_constants/routes";
import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { HeroDotBackground } from "./hero-dot-background.client";
import { HeroFlowAnimation } from "./hero-flow-animation.client";
import { HeroStats } from "./hero-stats";

const objectionRemovers = ["2-minute setup", "No credit card required"];

export function HeroSection() {
  return (
    <HeroDotBackground>
      <section className="w-full py-20 md:pt-24 md:pb-16">
        <div className="container mx-auto grid grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
          {/* Left column: copy */}
          <div className="flex flex-col items-start">
            <h1 className="max-w-xl text-4xl leading-tight font-normal md:text-5xl lg:text-6xl">
              The website feedback tool built for developers.
            </h1>

            <p className="mt-6 max-w-lg text-lg text-muted-foreground md:text-xl">
              Open-source client feedback for dev teams. Clients click on your
              live site or your videos and comment. You get the screenshot, the
              element and the browser context, ready for you or your coding
              agent to fix.
            </p>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Button asChild size="lg" data-demo-pin-target="hero-cta">
                <Link href={signupUrl}>
                  Get Started Free
                  <ArrowRightIcon />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href={"/docs" as Route}>Read the docs</Link>
              </Button>
            </div>

            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {objectionRemovers.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <CheckIcon className="size-3.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>

            <HeroStats />
          </div>

          {/* Right column: flow animation */}
          <div className="flex flex-col">
            <HeroFlowAnimation />
          </div>
        </div>
      </section>
    </HeroDotBackground>
  );
}
