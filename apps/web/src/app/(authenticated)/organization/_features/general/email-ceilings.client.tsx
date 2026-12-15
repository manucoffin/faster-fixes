"use client";

import type { GetEmailCeilingsOutput } from "@/app/(authenticated)/organization/_services/get-email-ceilings";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@workspace/ui/components/skeleton";

type Ceiling = Extract<
  GetEmailCeilingsOutput,
  { isCloud: true }
>["emailCeiling"];

/**
 * The Organization's two ceilings on emails to Reviewers, with what is used.
 * Renders nothing off the cloud, where there is no ceiling, and nothing on a
 * failed read: the figures are information, not a gate.
 */
export function EmailCeilings() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const ceilingsQuery = useQuery(
    trpc.authenticated.organization.getEmailCeilings.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(ceilingsQuery, {
    Loading: <Skeleton className="h-24 w-full" />,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data }) =>
      data.isCloud ? (
        <div className="flex flex-col gap-4">
          <CeilingLine
            label="Emails to Reviewers"
            unit="this period"
            ceiling={data.emailCeiling}
            note="Invite emails and reply notifications. Once the limit is reached, emails to Reviewers stop until it resets. Nothing else does."
          />
          <CeilingLine
            label="Invite emails"
            unit="in the last 24 hours"
            ceiling={data.inviteEmailCeiling}
            note="Counted from the first invite email of the window."
          />
        </div>
      ) : (
        <></>
      ),
  });
}

type CeilingLineProps = {
  label: string;
  unit: string;
  ceiling: Ceiling;
  note: string;
};

function CeilingLine({ label, unit, ceiling, note }: CeilingLineProps) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{label}</p>
      <p className="text-sm">
        <span className="tabular-nums">
          {ceiling.used.toLocaleString("en-US")} of{" "}
          {ceiling.limit.toLocaleString("en-US")}
        </span>{" "}
        {unit}.
      </p>
      <p className="text-sm text-muted-foreground">
        {ceiling.resetsAt ? `Resets on ${formatDay(ceiling.resetsAt)}. ` : ""}
        {note}
      </p>
    </div>
  );
}

function formatDay(date: Date) {
  return new Date(date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
