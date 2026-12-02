"use client";

import type { NarratedRecordingUsage as Usage } from "@/app/_domains/subscription/_services/get-narrated-recording-usage";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";

type NarratedRecordingUsageProps = { className?: string };

/**
 * How many narrated Recordings the Organization has received against its Plan.
 * Renders nothing off the cloud, where nothing is counted, and nothing on a
 * failed read: the counter is information, not a gate.
 */
export function NarratedRecordingUsage({
  className,
}: NarratedRecordingUsageProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const usageQuery = useQuery(
    trpc.subscription.getNarratedRecordingUsage.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(usageQuery, {
    Loading: <Skeleton className={cn("h-10 w-56", className)} />,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data: usage }) =>
      usage.isCloud ? (
        <UsageLines usage={usage} className={className} />
      ) : (
        <></>
      ),
  });
}

type UsageLinesProps = { usage: Usage; className?: string };

function UsageLines({ usage, className }: UsageLinesProps) {
  const duration = formatMinutes(usage.maxDurationSeconds);

  if (usage.basis === "total") {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        <span className="font-medium text-foreground tabular-nums">
          {usage.used} of {usage.limit}
        </span>{" "}
        narrated recordings, up to {duration} each.
      </p>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      <p className="text-sm font-medium">Narrated recordings</p>
      <p className="text-sm">
        <span className="tabular-nums">
          {usage.used} of {usage.limit}
        </span>{" "}
        this period.
      </p>
      <p className="text-sm text-muted-foreground">
        {usage.startsAgainAt
          ? `Starts again on ${formatDay(usage.startsAgainAt)}. `
          : ""}
        Up to {duration} each.
      </p>
    </div>
  );
}

function formatMinutes(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

function formatDay(date: Date) {
  return new Date(date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
