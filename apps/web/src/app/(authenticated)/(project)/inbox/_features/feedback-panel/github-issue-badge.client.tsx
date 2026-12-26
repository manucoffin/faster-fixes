"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { GithubIcon } from "@workspace/ui/components/icons/github-icon";
import { toast } from "sonner";

type GitHubIssueBadgeProps = {
  issueLink: {
    issueNumber: number;
    issueUrl: string;
    issueState: string;
  } | null;
  feedbackId: string;
  canCreateIssue: boolean;
  projectId: string;
};

export function GitHubIssueBadge({
  issueLink,
  feedbackId,
  canCreateIssue,
  projectId,
}: GitHubIssueBadgeProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const createIssueMutation = useMutation(
    trpc.authenticated.projects.feedback.createGitHubIssue.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.list.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.feedback.getDetail.queryKey({
              projectId,
            }),
          }),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.video.get.pathKey(),
          }),
        ]);
        toast.success("GitHub issue creation queued.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  if (issueLink) {
    return (
      <a
        href={issueLink.issueUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <GithubIcon className="size-3.5" />
        <span>#{issueLink.issueNumber}</span>
        <span className="text-xs">({issueLink.issueState})</span>
      </a>
    );
  }

  if (!canCreateIssue) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => createIssueMutation.mutate({ feedbackId })}
      disabled={createIssueMutation.isPending}
    >
      <GithubIcon className="mr-1 size-3.5" />
      Create GitHub issue
    </Button>
  );
}
