"use client";

import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { toast } from "sonner";

/**
 * The calling Member's own email preferences in the active Organization, open
 * to every Role. The email to Members links here from its footer.
 */
export function NotificationPreferences() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: activeOrg } = useActiveOrganization();
  const organizationId = activeOrg?.id ?? "";

  const preferencesQueryOptions =
    trpc.authenticated.organization.getNotificationPreferences.queryOptions(
      { organizationId },
      { enabled: !!organizationId },
    );
  const preferencesQuery = useQuery(preferencesQueryOptions);

  const updateMutation = useMutation(
    trpc.authenticated.organization.updateNotificationPreferences.mutationOptions(
      {
        onSuccess: async () => {
          await queryClient.invalidateQueries({
            queryKey: preferencesQueryOptions.queryKey,
          });
          toast.success("Notification settings updated.");
        },
        onError: (error) => toast.error(error.message),
      },
    ),
  );

  return (
    <DashboardSection
      title="Notifications"
      description={`The emails you receive from ${activeOrg?.name ?? "this organization"}. They apply to this organization only.`}
      cardTitle="Email"
      cardClassName="lg:max-w-md"
    >
      {matchQueryStatus(preferencesQuery, {
        Loading: <Skeleton className="h-10 w-full" />,
        Errored: (
          <Alert variant="destructive">
            <AlertDescription>
              Failed to load your notification settings. Try refreshing the
              page.
            </AlertDescription>
          </Alert>
        ),
        // The read always answers with the preferences; Empty only narrows the type.
        Empty: <Skeleton className="h-10 w-full" />,
        Success: ({ data: preferences }) => (
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="email-on-reviewer-reply" className="text-sm">
              Email me when a Reviewer replies on a Feedback assigned to me or
              that I replied on.
            </Label>
            <Switch
              id="email-on-reviewer-reply"
              checked={preferences.emailOnReviewerReply}
              disabled={updateMutation.isPending}
              onCheckedChange={(value) =>
                updateMutation.mutate({
                  organizationId,
                  emailOnReviewerReply: value,
                })
              }
            />
          </div>
        ),
      })}
    </DashboardSection>
  );
}
