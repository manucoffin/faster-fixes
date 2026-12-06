import { signupUrl } from "@/app/_constants/routes";
import { Button } from "@workspace/ui/components/button";
import { Card } from "@workspace/ui/components/card";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { HeroDotBackground } from "./hero-dot-background.client";
import { HeroFlowAnimation } from "./hero-flow-animation.client";
import { HeroHighlight } from "./hero-highlight";
import { HeroStack } from "./hero-stack";
import { HeroStats } from "./hero-stats";

const objectionRemovers = ["2-minute setup", "No credit card required"];

export function HeroSection() {
  return (
    <HeroDotBackground>
      <section className="w-full py-16 md:pt-20 md:pb-16">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-16">
            <h1 className="text-4xl leading-[1.05] font-normal md:text-6xl lg:text-7xl">
              The website feedback tool{" "}
              <span className="whitespace-nowrap">
                for <HeroHighlight>developers</HeroHighlight>.
              </span>
            </h1>

            <div className="flex flex-col items-start">
              <p className="text-lg text-muted-foreground">
                Open-source client feedback for dev teams. Clients click on your
                live site or your videos and comment. You get the screenshot,
                the element and the browser context, ready for you or your
                coding agent to fix.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg">
                  <Link href={signupUrl}>
                    Get Started Free
                    <ArrowRightIcon />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link href={"/docs" as Route}>Read the docs</Link>
                </Button>
              </div>

              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                {objectionRemovers.map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <CheckIcon className="size-3.5 shrink-0" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bento: the demo spans three columns and the three figures stack
              beside it; the stack tile closes the grid at full width. */}
          <div className="mt-12 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="col-span-2 justify-center p-3 lg:col-span-3 lg:row-span-3 lg:p-4">
              <HeroFlowAnimation />
            </Card>
            <HeroStats />
            <HeroStack />
          </div>
        </div>
      </section>
    </HeroDotBackground>
  );
}
