"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Label } from "@workspace/ui/components/label";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { AlertCircle } from "lucide-react";
import { useState } from "react";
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
  const [isConfirmingSharedReview, setIsConfirmingSharedReview] =
    useState(false);

  const updateMutation = useMutation(
    trpc.authenticated.projects.reviewerSettings.update.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: settingsQueryOptions.queryKey,
          }),
          // The Open origins dialog words its warning on Shared review.
          queryClient.invalidateQueries(
            trpc.authenticated.projects.get.queryOptions({ projectId }),
          ),
        ]);
        toast.success("Settings updated.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return matchQueryStatus(settingsQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (error) => (
      <Empty className="border-none p-4">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AlertCircle />
          </EmptyMedia>
          <EmptyTitle>Failed to load the Reviewer settings</EmptyTitle>
          <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    // The read always answers with the settings; Empty only narrows the type.
    Empty: <Skeleton className="h-16 w-full" />,
    Success: ({ data: settings }) => (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="shared-review" className="text-sm">
            Reviewers see each other&apos;s feedback.
          </Label>
          <Switch
            id="shared-review"
            checked={settings.sharedReview}
            disabled={!settings.canUpdate || updateMutation.isPending}
            onCheckedChange={(value) => {
              // Turning it on exposes Feedback written in private: confirm first.
              if (value) {
                setIsConfirmingSharedReview(true);
                return;
              }
              updateMutation.mutate({ projectId, sharedReview: false });
            }}
          />
        </div>
        <AlertDialog
          open={isConfirmingSharedReview}
          onOpenChange={setIsConfirmingSharedReview}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Share feedback between Reviewers?
              </AlertDialogTitle>
              <AlertDialogDescription>
                Every existing feedback of this project, including feedback
                submitted while this was off, becomes visible to every Reviewer
                of the project.
                {settings.hasOpenOrigins ? (
                  <span className="mt-2 block font-medium text-foreground">
                    Anyone visiting an open origin will be able to read the
                    feedback of others.
                  </span>
                ) : null}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  updateMutation.mutate({ projectId, sharedReview: true })
                }
              >
                Share feedback
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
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
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="notify-reviewer-on-resolved" className="text-sm">
            Email the Reviewer when their feedback is resolved.
          </Label>
          <Switch
            id="notify-reviewer-on-resolved"
            checked={settings.notifyReviewerOnResolved}
            disabled={!settings.canUpdate || updateMutation.isPending}
            onCheckedChange={(value) =>
              updateMutation.mutate({
                projectId,
                notifyReviewerOnResolved: value,
              })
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
