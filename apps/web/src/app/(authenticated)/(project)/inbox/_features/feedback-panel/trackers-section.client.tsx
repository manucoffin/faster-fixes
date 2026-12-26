"use client";

import { usePlanGate } from "@/app/_domains/subscription";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { GitHubIssueBadge } from "./github-issue-badge.client";
import { JiraIssueBadge } from "./jira-issue-badge.client";
import { LinearIssueBadge } from "./linear-issue-badge.client";
import { TrelloCardBadge } from "./trello-card-badge.client";

type FeedbackItem = GetFeedbackDetailOutput;

type TrackersSectionProps = {
  feedbackId: string;
  projectId: string;
  hasGitHubLink: boolean;
  hasLinearLink: boolean;
  hasJiraLink: boolean;
  hasTrelloLink: boolean;
  githubIssueLink: FeedbackItem["issueLink"];
  linearIssueLink: FeedbackItem["linearIssueLink"];
  jiraIssueLink: FeedbackItem["jiraIssueLink"];
  trelloIssueLink: FeedbackItem["trelloIssueLink"];
};

export function TrackersSection({
  feedbackId,
  projectId,
  hasGitHubLink,
  hasLinearLink,
  hasJiraLink,
  hasTrelloLink,
  githubIssueLink,
  linearIssueLink,
  jiraIssueLink,
  trelloIssueLink,
}: TrackersSectionProps) {
  const { canAccess } = usePlanGate();

  // On a Plan without a Tracker, its Project link is kept and creates nothing:
  // only an existing Issue link is shown.
  const canCreateGitHubIssue = hasGitHubLink && canAccess("githubIntegration");
  const canCreateLinearIssue = hasLinearLink && canAccess("linearIntegration");
  const canCreateJiraIssue = hasJiraLink && canAccess("jiraIntegration");
  const canCreateTrelloCard = hasTrelloLink && canAccess("trelloIntegration");

  const showGitHub = canCreateGitHubIssue || githubIssueLink !== null;
  const showLinear = canCreateLinearIssue || linearIssueLink !== null;
  const showJira = canCreateJiraIssue || jiraIssueLink !== null;
  const showTrello = canCreateTrelloCard || trelloIssueLink !== null;

  if (!showGitHub && !showLinear && !showJira && !showTrello) return null;

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-xs font-medium text-muted-foreground uppercase">
        Trackers
      </h4>
      <div className="flex flex-col gap-2">
        {showGitHub && (
          <GitHubIssueBadge
            issueLink={githubIssueLink}
            feedbackId={feedbackId}
            canCreateIssue={canCreateGitHubIssue}
            projectId={projectId}
          />
        )}
        {showLinear && (
          <LinearIssueBadge
            issueLink={linearIssueLink}
            feedbackId={feedbackId}
            canCreateIssue={canCreateLinearIssue}
            projectId={projectId}
          />
        )}
        {showJira && (
          <JiraIssueBadge
            issueLink={jiraIssueLink}
            feedbackId={feedbackId}
            canCreateIssue={canCreateJiraIssue}
            projectId={projectId}
          />
        )}
        {showTrello && (
          <TrelloCardBadge
            issueLink={trelloIssueLink}
            feedbackId={feedbackId}
            canCreateCard={canCreateTrelloCard}
            projectId={projectId}
          />
        )}
      </div>
    </div>
  );
}
