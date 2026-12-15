"use client";

import type { ListUserEmailCeilingsOutput } from "@/app/admin/users/_services/list-user-email-ceilings";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { EmailCeilingOverrideForm } from "./email-ceiling-override-form.client";

type EmailCeilingCardProps = { userId: string };

/**
 * The Email ceiling of each of the User's Organizations, with the override an
 * instance administrator may set. Renders nothing off the cloud, where the
 * list is empty.
 */
export function EmailCeilingCard({ userId }: EmailCeilingCardProps) {
  const trpc = useTRPC();
  const ceilingsQuery = useQuery(
    trpc.admin.users.emailCeiling.list.queryOptions({ userId }),
  );

  return matchQueryStatus(ceilingsQuery, {
    Loading: (
      <Card>
        <CardHeader>
          <CardTitle>Email ceiling</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    ),
    Errored: (error) => (
      <Card>
        <CardHeader>
          <CardTitle>Email ceiling</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-destructive">{getErrorMessage(error)}</p>
        </CardContent>
      </Card>
    ),
    Empty: <></>,
    Success: ({ data: ceilings }) => (
      <Card>
        <CardHeader>
          <CardTitle>Email ceiling</CardTitle>
          <CardDescription>
            Emails to Reviewers per period. An override replaces the plan&apos;s
            level on any plan, with no end date. Leave it empty to use the
            plan&apos;s level.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {ceilings.map((ceiling) => (
            <CeilingRow key={ceiling.organizationId} ceiling={ceiling} />
          ))}
        </CardContent>
      </Card>
    ),
  });
}

type CeilingRowProps = { ceiling: ListUserEmailCeilingsOutput[number] };

function CeilingRow({ ceiling }: CeilingRowProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-medium">{ceiling.organizationName}</p>
        <p className="text-sm text-muted-foreground">
          {ceiling.used.toLocaleString("en-US")} of{" "}
          {ceiling.limit?.toLocaleString("en-US")} used
          {ceiling.override !== null && ", overridden"}
        </p>
      </div>
      <EmailCeilingOverrideForm
        organizationId={ceiling.organizationId}
        override={ceiling.override}
      />
    </div>
  );
}
