"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { toast } from "sonner";

type ReviewerSettingsSectionProps = {
  projectId: string;
};

export function ReviewerSettingsSection({
  projectId,
}: ReviewerSettingsSectionProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const settingsQueryOptions =
    trpc.authenticated.projects.reviewerSettings.get.queryOptions({
      projectId,
    });
  const settingsQuery = useQuery(settingsQueryOptions);

  const updateMutation = useMutation(
    trpc.authenticated.projects.reviewerSettings.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: settingsQueryOptions.queryKey,
        });
        toast.success("Settings updated.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return matchQueryStatus(settingsQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load the Reviewer settings. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    // The read always answers with the settings; Empty only narrows the type.
    Empty: <Skeleton className="h-16 w-full" />,
    Success: ({ data: settings }) => (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="notify-reviewer-on-reply" className="text-sm">
            Email the Reviewer when the team replies.
          </Label>
          <Switch
            id="notify-reviewer-on-reply"
            checked={settings.notifyReviewerOnReply}
            disabled={!settings.canUpdate || updateMutation.isPending}
            onCheckedChange={(value) =>
              updateMutation.mutate({ projectId, notifyReviewerOnReply: value })
            }
          />
        </div>
        {settings.canUpdate ? null : (
          <p className="text-sm text-muted-foreground">
            Only owners and admins can change these settings.
          </p>
        )}
      </div>
    ),
  });
}
