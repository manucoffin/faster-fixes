import { HeroDotBackground } from "../../../(home)/_features/hero/hero-dot-background.client";
import { TrelloHeroAnimation } from "../_components/trello-hero-animation";
import { IntegrationActions } from "../../_components/integration-actions";
import { IntegrationBreadcrumb } from "../../_components/integration-breadcrumb";

export function TrelloHero() {
  return (
    <HeroDotBackground>
      <section className="w-full pt-8 pb-20 md:pb-24">
        <div className="container mx-auto px-4">
          <IntegrationBreadcrumb label="Trello" />

          <div className="mt-12 grid grid-cols-1 items-center gap-12 md:mt-16 lg:grid-cols-2 lg:gap-16">
            <div className="flex flex-col items-start">
              <h1 className="max-w-xl text-4xl leading-tight font-normal tracking-tight text-balance md:text-5xl lg:text-6xl">
                Trello integration: client feedback lands on the board you and
                your team already use
              </h1>

              <div className="mt-10 flex flex-col gap-4 sm:flex-row">
                <IntegrationActions
                  docsHref="/docs/integrations/trello"
                  pricingLabel="See pricing"
                />
              </div>
            </div>

            <TrelloHeroAnimation className="aspect-[4/3]" />
          </div>
        </div>
      </section>
    </HeroDotBackground>
  );
}
