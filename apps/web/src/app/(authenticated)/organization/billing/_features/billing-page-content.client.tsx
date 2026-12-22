"use client";

import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { PlanSelection } from "@/app/_domains/subscription/upgrade-subscription/plan-selection.client";
import { usePlanGate } from "@/app/_domains/subscription";
import { NarratedRecordingUsage } from "./narrated-recording-usage.client";
import { CurrentPlanCard } from "./current-plan/current-plan-card.client";
import { PastInvoicesCard } from "./past-invoices/past-invoices-card.client";
import { SubscriptionStatusBanner } from "./subscription-status/subscription-status-banner.client";

export function BillingPageContent() {
  const { isFreePlan } = usePlanGate();

  if (isFreePlan) {
    return (
      <DashboardPageContent
        title="Subscribe"
        breadcrumbs={[{ label: "Organization" }, { label: "Upgrade" }]}
      >
        <p className="mb-2 text-muted-foreground">
          Select the plan that best fits your needs.
        </p>
        <NarratedRecordingUsage className="mb-6" />
        <div className="max-w-3xl">
          <PlanSelection />
        </div>
      </DashboardPageContent>
    );
  }

  return (
    <DashboardPageContent
      title="Billing"
      breadcrumbs={[{ label: "Organization" }, { label: "Billing" }]}
    >
      <SubscriptionStatusBanner />

      <div className="mt-4">
        <div className="flex flex-col gap-4 lg:flex-row">
          <div className="lg:w-3/5">
            <CurrentPlanCard />
          </div>

          <div className="lg:w-2/5">
            <PastInvoicesCard />
          </div>
        </div>
      </div>
    </DashboardPageContent>
  );
}
