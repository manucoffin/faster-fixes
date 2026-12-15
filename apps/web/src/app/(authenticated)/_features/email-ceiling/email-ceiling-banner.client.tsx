"use client";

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
import { MailX } from "lucide-react";
import Link from "next/link";

/**
 * Tells `owner` and `admin` Members that emails to Reviewers have stopped
 * because the Organization reached its Email ceiling. Not dismissible: it
 * leaves with the next read after the period resets or the ceiling rises.
 * Renders nothing for other Roles, off the cloud, while loading or on a failed
 * read, since it gates nothing.
 */
export function EmailCeilingBanner() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();

  const bannerQuery = useQuery(
    trpc.authenticated.organization.getEmailCeilingBanner.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return matchQueryStatus(bannerQuery, {
    Loading: <></>,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data: banner }) =>
      banner.show ? (
        <Alert className="mb-4">
          <MailX />
          <AlertTitle>Emails to Reviewers have stopped</AlertTitle>
          <AlertDescription>
            <p>
              Your organization reached its email limit for this period. Invite
              emails and Reviewer notifications resume on{" "}
              {formatDay(banner.resetsAt)}. Replies and status changes keep
              working.
            </p>
            <Button variant="outline" size="sm" className="mt-2" asChild>
              <Link href="/organization">View usage</Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <></>
      ),
  });
}

function formatDay(date: Date) {
  return new Date(date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
