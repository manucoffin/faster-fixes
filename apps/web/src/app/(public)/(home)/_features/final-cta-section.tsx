import { InstallPanel } from "@/app/_domains/project/_components/install-panel.client";
import { signupUrl } from "@/app/_constants/routes";
import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

export function FinalCtaSection() {
  return (
    <section className="w-full bg-muted/50 py-16 md:py-24">
      <div className="container mx-auto grid grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 className="text-3xl font-bold md:text-4xl">
            Add the widget to your site in two minutes.
          </h2>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground md:text-xl">
            Install it with one package or one script tag, then send your client
            the link. The Free plan has no time limit.
          </p>

          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <Button asChild size="lg">
              <Link href={signupUrl}>
                Get Started Free
                <ArrowRightIcon />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={"/docs/widget/overview" as Route}>Read the docs</Link>
            </Button>
          </div>
        </div>

        <InstallPanel />
      </div>
    </section>
  );
}
