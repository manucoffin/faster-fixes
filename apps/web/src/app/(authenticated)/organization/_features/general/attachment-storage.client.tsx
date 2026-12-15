"use client";

import { formatBytes } from "@/app/_domains/video";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@workspace/ui/components/skeleton";

/**
 * The Organization's Attachment storage, used and limit. Renders nothing off
 * the cloud, where there is no limit, and nothing on a failed read: the
 * figures are information, not a gate.
 */
export function AttachmentStorage() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const storageQuery = useQuery(
    trpc.authenticated.organization.getAttachmentStorageUsage.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(storageQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data }) => (
      <div className="space-y-1">
        <p className="text-sm font-medium">Attachment storage</p>
        <p className="text-sm">
          <span className="tabular-nums">
            {formatBytes(data.used)} of {formatBytes(data.limit)}
          </span>{" "}
          used.
        </p>
        <p className="text-sm text-muted-foreground">
          Files added to feedback and comments. Once the limit is reached, new
          files are refused and stored ones stay. Deleting a file frees its
          space at once.
        </p>
      </div>
    ),
  });
}
