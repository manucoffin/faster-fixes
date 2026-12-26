import { signupUrl } from "@/app/_constants/routes";
import { InstallPanel } from "@/app/_domains/project/_components/install-panel.client";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

type InstallCtaProps = {
  // The heading and its paragraph.
  children: ReactNode;
  className: string;
  signupLabel: string;
  link?: { label: string; href: Route | `/docs/${string}` };
};

export function InstallCta({
  children,
  className,
  signupLabel,
  link = { label: "Read the docs", href: "/docs/widget/overview" },
}: InstallCtaProps) {
  return (
    <section className={cn("w-full bg-muted/50", className)}>
      <div className="container mx-auto grid grid-cols-1 items-center gap-12 px-4 lg:grid-cols-2 lg:gap-16">
        <div>
          {children}

          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <Button asChild size="lg">
              <Link href={signupUrl}>
                {signupLabel}
                <ArrowRightIcon />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={link.href}>{link.label}</Link>
            </Button>
          </div>
        </div>

        <InstallPanel />
      </div>
    </section>
  );
}
