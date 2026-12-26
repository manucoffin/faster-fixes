import type { ComponentProps, ReactNode } from "react";
import { IntegrationActions } from "./integration-actions";

type IntegrationCtaProps = ComponentProps<typeof IntegrationActions> & {
  title: string;
  children: ReactNode;
};

export function IntegrationCta({
  title,
  children,
  ...actions
}: IntegrationCtaProps) {
  return (
    <section className="w-full bg-muted/50 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <h2 className="text-3xl font-bold md:text-4xl">{title}</h2>
          <p className="mt-4 text-lg text-muted-foreground md:text-xl">
            {children}
          </p>

          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            <IntegrationActions {...actions} />
          </div>
        </div>
      </div>
    </section>
  );
}
