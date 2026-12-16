"use client";

import { formatFeedbackTime } from "@/app/_domains/video/_helpers/format-timecode";
import { format, formatDistanceToNow } from "date-fns";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  formatEnvironment,
  formatPagePath,
  type getFeedbackDetailSections,
} from "../../_helpers/feedback-detail";
import type { ListFeedbackOutput } from "../../_services/list-feedback";
import { AssigneeSelect } from "./assignee-select.client";
import { CopyFeedbackMarkdown } from "./copy-feedback-markdown.client";
import { CustomMetadataSection } from "./custom-metadata-section.client";
import { DueDatePicker } from "./due-date-picker.client";
import { LabelsField } from "./labels-field.client";
import { PrioritySelect } from "./priority-select.client";
import { StatusSelect } from "./status-select.client";
import { TrackersSection } from "./trackers-section.client";
import { ViewDiagnosticsDialog } from "./view-diagnostics-dialog.client";

type FeedbackItem = ListFeedbackOutput[number];

type FeedbackPropertiesRailProps = {
  feedback: FeedbackItem;
  sections: ReturnType<typeof getFeedbackDetailSections>;
  projectId: string;
  hasGitHubLink: boolean;
  hasLinearLink: boolean;
  hasJiraLink: boolean;
  hasTrelloLink: boolean;
};

export function FeedbackPropertiesRail({
  feedback,
  sections,
  projectId,
  hasGitHubLink,
  hasLinearLink,
  hasJiraLink,
  hasTrelloLink,
}: FeedbackPropertiesRailProps) {
  const environment = formatEnvironment(feedback);

  return (
    <>
      <Property label="Status">
        <StatusSelect feedbackId={feedback.id} value={feedback.status} />
      </Property>

      <AssigneeSelect
        feedbackId={feedback.id}
        value={feedback.assignee?.id ?? null}
      />

      <Property label="Priority">
        <PrioritySelect feedbackId={feedback.id} value={feedback.priority} />
      </Property>

      <Property label="Labels">
        <LabelsField feedbackId={feedback.id} value={feedback.labels} />
      </Property>

      <Property label="Due date">
        <DueDatePicker
          feedbackId={feedback.id}
          status={feedback.status}
          value={feedback.dueDate}
        />
      </Property>

      <TrackersSection
        feedbackId={feedback.id}
        projectId={projectId}
        hasGitHubLink={hasGitHubLink}
        hasLinearLink={hasLinearLink}
        hasJiraLink={hasJiraLink}
        hasTrelloLink={hasTrelloLink}
        githubIssueLink={feedback.issueLink}
        linearIssueLink={feedback.linearIssueLink}
        jiraIssueLink={feedback.jiraIssueLink}
        trelloIssueLink={feedback.trelloIssueLink}
      />

      <div className="h-px shrink-0 bg-border" />

      {sections.video && feedback.videoId && (
        <Property label="Video">
          <Link
            href={`/videos/${feedback.videoId}?feedbackId=${feedback.id}`}
            className="max-w-full text-sm text-primary hover:underline"
            title={feedback.videoTitle ?? undefined}
          >
            <span className="block truncate">{feedback.videoTitle}</span>
          </Link>
          {feedback.startMs !== null && (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {formatFeedbackTime(feedback.startMs, feedback.endMs)}
            </span>
          )}
        </Property>
      )}

      {sections.page && feedback.pageUrl && (
        <Property label="Page">
          <a
            href={feedback.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 text-sm text-primary hover:underline"
            title={feedback.pageUrl}
          >
            <span className="truncate">{formatPagePath(feedback.pageUrl)}</span>
            <ExternalLink className="size-3 shrink-0" />
          </a>
        </Property>
      )}

      <Property label="Reported by">
        <span className="text-sm">{feedback.reviewer.name}</span>
        <span className="text-xs text-muted-foreground">
          {format(new Date(feedback.createdAt), "MMM d, yyyy")}, updated{" "}
          {formatDistanceToNow(new Date(feedback.updatedAt), {
            addSuffix: true,
          })}
        </span>
      </Property>

      {sections.environment && (
        <Property label="Environment">
          <span className="text-sm">
            {environment.browser ?? "Unknown browser"}
          </span>
          {environment.details && (
            <span className="text-xs text-muted-foreground">
              {environment.details}
            </span>
          )}
        </Property>
      )}

      {sections.customMetadata && (
        <CustomMetadataSection customMetadata={feedback.customMetadata} />
      )}

      <div className="mt-auto flex flex-col gap-2">
        {sections.diagnostics && (
          <ViewDiagnosticsDialog
            projectId={projectId}
            feedbackId={feedback.id}
          />
        )}
        <CopyFeedbackMarkdown projectId={projectId} feedbackId={feedback.id} />
      </div>
    </>
  );
}

type PropertyProps = {
  label: string;
  children: ReactNode;
};

function Property({ label, children }: PropertyProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground uppercase">
        {label}
      </h4>
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        {children}
      </div>
    </div>
  );
}
