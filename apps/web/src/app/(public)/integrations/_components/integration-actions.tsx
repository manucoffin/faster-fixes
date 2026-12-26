import { Button } from "@workspace/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

type IntegrationActionsProps = {
  docsHref: `/docs/${string}`;
  docsLabel?: string;
  pricingLabel: string;
};

export function IntegrationActions({
  docsHref,
  docsLabel = "Read the docs",
  pricingLabel,
}: IntegrationActionsProps) {
  return (
    <>
      <Button asChild size="lg">
        <Link href={docsHref}>
          {docsLabel}
          <ArrowRightIcon />
        </Link>
      </Button>
      <Button asChild variant="outline" size="lg">
        <Link href="/pricing">{pricingLabel}</Link>
      </Button>
    </>
  );
}
