import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@workspace/ui/components/breadcrumb";
import Link from "next/link";
import { HeroDotBackground } from "../../(home)/_features/hero/hero-dot-background.client";

export function FeaturesHero() {
  return (
    <HeroDotBackground>
      <section className="w-full pt-8 pb-16 md:pb-24">
        <div className="container mx-auto px-4">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/">Home</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Features</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>

          <div className="mt-12 grid grid-cols-1 gap-6 md:mt-16 lg:grid-cols-2 lg:items-end lg:gap-16">
            <h1 className="text-5xl leading-none font-normal tracking-tight md:text-6xl lg:text-7xl">
              Features
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground md:text-xl">
              FasterFixes turns client feedback on a website or a video into a
              report a developer, or a coding agent, can act on. Here is what
              each part does.
            </p>
          </div>
        </div>
      </section>
    </HeroDotBackground>
  );
}
