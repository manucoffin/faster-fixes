import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { Webhook } from "lucide-react";
import Link from "next/link";
import { WebhookEndpointList } from "./_features/webhook-endpoint-list.client";

export default function WebhooksPage() {
  return (
    <DashboardPageContent
      breadcrumbs={[{ label: "Organization" }, { label: "Webhooks" }]}
    >
      <DashboardSection
        title={
          <span className="flex items-center gap-2.5">
            <Webhook className="size-6 shrink-0" />
            Webhooks
          </span>
        }
        description={
          <>
            Send a signed request to your own endpoint when feedback is
            submitted or its status changes. To read or update feedback in
            return, use the REST API with an API token.{" "}
            <Link
              href="/docs/api-reference/overview"
              className="text-primary underline underline-offset-4 hover:text-primary/80"
            >
              REST API docs
            </Link>
          </>
        }
        cardTitle="Webhooks"
        cardClassName="lg:max-w-lg"
      >
        <WebhookEndpointList />
      </DashboardSection>
    </DashboardPageContent>
  );
}
