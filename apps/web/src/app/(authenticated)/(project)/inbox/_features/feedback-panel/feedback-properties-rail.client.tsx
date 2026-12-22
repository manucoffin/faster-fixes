"use client";

import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { AssigneeSelect } from "./assignee-select.client";
import { DueDatePicker } from "./due-date-picker.client";
import { LabelsField } from "./labels-field.client";
import { PrioritySelect } from "./priority-select.client";
import { Property } from "./property";
import { StatusSelect } from "./status-select.client";
import { TrackersSection } from "./trackers-section.client";

type FeedbackItem = GetFeedbackDetailOutput;

type FeedbackPropertiesRailProps = {
  feedback: FeedbackItem;
  projectId: string;
  hasGitHubLink: boolean;
  hasLinearLink: boolean;
  hasJiraLink: boolean;
  hasTrelloLink: boolean;
};

/** How the team handles the Feedback; what it says is in the content column. */
export function FeedbackPropertiesRail({
  feedback,
  projectId,
  hasGitHubLink,
  hasLinearLink,
  hasJiraLink,
  hasTrelloLink,
}: FeedbackPropertiesRailProps) {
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
    </>
  );
}
