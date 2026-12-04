"use client";

import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { canManageWebhooks } from "@/app/_domains/webhooks/_helpers/can-manage-webhooks";
import { useActiveMemberRole } from "@/lib/auth";
import { Webhook } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { WebhookEndpointList } from "./webhook-endpoint-list.client";

/** The "Webhooks" section of the Integrations page, absent for a `member`. */
export function WebhooksSection() {
  const { data: memberRole } = useActiveMemberRole();

  if (!canManageWebhooks(memberRole?.role)) return null;

  return (
    <DashboardSection
      title={
        <span className="flex items-center gap-2.5">
          <Webhook className="size-6 shrink-0" />
          Webhooks
        </span>
      }
      description={
        <>
          Send a signed request to your own endpoint when feedback is submitted
          or its status changes. To read or update feedback in return, use the
          REST API with an API token.{" "}
          <Link
            href={"/docs/api-reference/rest-api" as Route}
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
  );
}
