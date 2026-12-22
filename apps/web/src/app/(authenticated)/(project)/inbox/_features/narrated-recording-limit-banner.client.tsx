"use client";

import { SubscriptionPlanName } from "@/app/_domains/subscription";
import type { NarratedRecordingUsage } from "@/app/_domains/subscription/_services/get-narrated-recording-usage";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { MicOff } from "lucide-react";
import Link from "next/link";

/**
 * Tells every Member why Reviewers no longer record once the Organization
 * reached its count of narrated Recordings. Not dismissible: it leaves with the
 * next read that finds a place free. Renders nothing off the cloud, below the
 * count, and while loading or on a failed read, since it gates nothing.
 */
export function NarratedRecordingLimitBanner() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const usageQuery = useQuery(
    trpc.subscription.getNarratedRecordingUsage.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(usageQuery, {
    Loading: <></>,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data: usage }) =>
      usage.isCloud && usage.reached ? <LimitAlert usage={usage} /> : <></>,
  });
}

type LimitAlertProps = { usage: NarratedRecordingUsage };

function LimitAlert({ usage }: LimitAlertProps) {
  const canChangePlan = usage.plan !== SubscriptionPlanName.Agency;

  return (
    <Alert>
      <MicOff />
      <AlertTitle>Narrated recordings limit reached</AlertTitle>
      <AlertDescription>
        <p>{describeLimit(usage)}</p>
        {canChangePlan && (
          <Button variant="outline" size="sm" className="mt-2" asChild>
            <Link href="/organization/billing">Change plan</Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

function describeLimit(usage: NarratedRecordingUsage) {
  if (usage.basis === "total") {
    return `Your organization has ${usage.used} of the ${usage.limit} narrated recordings the Free plan allows. Reviewers can no longer record one until a recording is removed.`;
  }

  const until = usage.startsAgainAt
    ? `until ${formatDay(usage.startsAgainAt)}`
    : "until the next period";
  return `Your organization has received ${usage.used} of its ${usage.limit} narrated recordings this period. Reviewers can no longer record one ${until}.`;
}

function formatDay(date: Date) {
  return new Date(date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
