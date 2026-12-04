"use client";

// PROTOTYPE, throwaway (wayfinder ticket 643). Three variants of the
// "Webhooks" section of the Integrations page, switchable with `?variant=A|B|C`
// and `?scenario=populated|empty|free`. State lives in memory and resets on
// reload. Nothing here is wired to a server.
import { ChevronLeft, ChevronRight, Webhook } from "lucide-react";
import { useEffect } from "react";
import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { usePrototypeParams } from "./use-prototype-params";
import { VariantADetail, VariantAList } from "./variant-a.client";
import { VariantB } from "./variant-b.client";
import { VariantC } from "./variant-c.client";
import { SCENARIOS } from "./webhooks-prototype-store";

const VARIANTS = [
  { key: "A", name: "Dedicated page" },
  { key: "B", name: "Side sheet" },
  { key: "C", name: "Log first" },
] as const;

function useVariant() {
  const params = usePrototypeParams();
  const index = Math.max(
    0,
    VARIANTS.findIndex((v) => v.key === params.get("variant")),
  );
  return { index, variant: VARIANTS[index] ?? VARIANTS[0], params };
}

function PrototypeSwitcher() {
  const { index, variant, params } = useVariant();
  const scenario = params.get("scenario") ?? "populated";

  const cycle = (delta: number) => {
    const next = VARIANTS[(index + delta + VARIANTS.length) % VARIANTS.length];
    params.set({ variant: next?.key ?? "A", endpoint: null });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft") cycle(-1);
      if (event.key === "ArrowRight") cycle(1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-full bg-foreground px-3 py-1.5 text-sm text-background shadow-xl">
      <button
        type="button"
        aria-label="Previous variant"
        onClick={() => cycle(-1)}
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-36 text-center font-medium">
        {variant.key} ({variant.name})
      </span>
      <button type="button" aria-label="Next variant" onClick={() => cycle(1)}>
        <ChevronRight className="size-4" />
      </button>
      <span className="h-4 w-px bg-background/30" />
      {SCENARIOS.map((name) => (
        <button
          key={name}
          type="button"
          onClick={() => params.set({ scenario: name, endpoint: null })}
          className={
            name === scenario
              ? "font-medium underline underline-offset-4"
              : "opacity-60"
          }
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** The "Webhooks" section, mounted at the end of the Integrations page. */
export function WebhooksPrototypeSection() {
  const { variant } = useVariant();

  return (
    <>
      {variant.key === "C" ? (
        <VariantC />
      ) : (
        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <Webhook className="size-6 shrink-0" />
              Webhooks
            </span>
          }
          description="Send a signed request to your own endpoint when feedback is submitted or its status changes."
          cardTitle="Webhooks"
          cardClassName="lg:max-w-lg"
        >
          {variant.key === "A" ? <VariantAList /> : <VariantB />}
        </DashboardSection>
      )}
      <PrototypeSwitcher />
    </>
  );
}

type WebhooksPrototypeEndpointPageProps = { endpointId: string };

/** Variant A only: the page an endpoint opens, standing in for a real route. */
export function WebhooksPrototypeEndpointPage({
  endpointId,
}: WebhooksPrototypeEndpointPageProps) {
  return (
    <>
      <VariantADetail endpointId={endpointId} />
      <PrototypeSwitcher />
    </>
  );
}
