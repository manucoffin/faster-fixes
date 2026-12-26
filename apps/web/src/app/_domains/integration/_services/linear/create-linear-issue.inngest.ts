import {
  formatIssueBody,
  formatIssueTitle,
} from "../../_helpers/github/format-issue-body";
import type { CustomMetadata, DiagnosticTrail } from "@fasterfixes/core";
import { decryptToken } from "./token-crypto";
import { getLinearClient } from "./linear-client";
import { getFeedbackStateId } from "./get-feedback-state-id";
import { isLinearStateTypeMirroring } from "../../_helpers/linear/state-mapping";
import { getValidLabelIds } from "./get-valid-label-ids";
import { LinearRequestError } from "./linear-request-error";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { buildFeedbackDashboardUrl } from "@/app/_domains/feedback";
import { findAwaitedFeedback } from "../../_helpers/find-awaited-feedback";
import { isNarratedRecordingRemoved } from "../../_helpers/is-narrated-recording-removed";
import { hasIntegrationInPlan } from "../has-integration-in-plan";
import { refreshIssueRecording } from "../refresh-issue-recording";
import { prismaStatusConvergence } from "../_prisma-status-convergence";
import { convergeTracker } from "../converge-tracker";
import { createIssueLink } from "../create-issue-link";
import { toIssueLinkActor } from "../../_helpers/to-issue-link-actor";
import { linearTrackerAdapter } from "./_linear-tracker-adapter";
import {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  FeedbackStatusEnum,
  readTitleFirstSentence,
} from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import { inngest } from "@/server/inngest";
import {
  feedbackCreatedEvent,
  feedbackIntegrationIssueRequestedEvent,
} from "@/server/inngest/events";

export const createLinearIssue = inngest.createFunction(
  {
    id: "create-linear-issue",
    retries: 3,
    concurrency: { key: "event.data.feedbackId", limit: 1 },
    triggers: [
      { event: feedbackCreatedEvent },
      {
        event: feedbackIntegrationIssueRequestedEvent,
        if: "event.data.target == 'linear'",
      },
    ],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;

    const found = await readFeedback(feedbackId);

    if (!found) return { skipped: "feedback_not_found" };
    if (found.linearIssueLink) {
      return { skipped: "linear_issue_already_exists" };
    }

    const link = found.project.linearLink;
    if (!link) return { skipped: "no_linear_link" };

    // On a Plan without the Integration the link is kept and nothing goes
    // through it. Read once: a run past this point goes to its end.
    if (!(await hasIntegrationInPlan(found.project.organizationId, "linear"))) {
      return { skipped: "linear_not_in_plan" };
    }

    // Auto-create only fires on `feedback/created`. Manual trigger
    // (`feedback/integration-issue-requested`) bypasses the auto-create switch.
    const isManualTrigger =
      event.name === "feedback/integration-issue-requested";
    if (!isManualTrigger && !link.autoCreateIssues) {
      return { skipped: "auto_create_disabled" };
    }

    const feedback = await findAwaitedFeedback({
      event,
      step,
      feedback: found,
      readFeedback: () => readFeedback(feedbackId),
    });
    if (!feedback) return { skipped: "feedback_not_found" };
    // An Issue created by hand during the wait wins.
    if (feedback.linearIssueLink) {
      return { skipped: "linear_issue_already_exists" };
    }

    const accessToken = decryptToken(link.linearInstallation.accessToken);
    const client = getLinearClient(accessToken);

    const status = FeedbackStatusEnum.parse(feedback.status);
    const resolved = await getFeedbackStateId({
      client,
      link,
      feedbackStatus: status,
    });

    if (!resolved) {
      return { skipped: "no_team_states_available" };
    }

    const { valid: validLabels, droppedCount } = await getValidLabelIds(
      client,
      link.teamId,
      link.defaultLabelIds,
    );

    let screenshotUrl: string | null = null;
    if (feedback.screenshot) {
      screenshotUrl = await getSignedAssetUrl(feedback.screenshot, 3600);
    }

    const dashboardUrl = buildFeedbackDashboardUrl(feedback);
    const recording = await refreshIssueRecording(feedback);

    const title = formatIssueTitle({
      description: feedback.description,
      recordingDurationMs: feedback.recordingDurationMs,
      firstSentence: readTitleFirstSentence(feedback.transcript),
    });
    const description = formatIssueBody({
      id: feedback.id,
      description: feedback.description,
      pageUrl: feedback.pageUrl,
      selector: feedback.selector,
      clickX: feedback.clickX,
      clickY: feedback.clickY,
      browserName: feedback.browserName,
      browserVersion: feedback.browserVersion,
      os: feedback.os,
      viewportWidth: feedback.viewportWidth,
      viewportHeight: feedback.viewportHeight,
      screenshotUrl,
      reviewerName: feedback.reviewer.name,
      metadata: feedback.metadata as Record<string, unknown> | null,
      diagnosticTrail: feedback.diagnosticTrail as DiagnosticTrail | null,
      customMetadata: feedback.customMetadata as CustomMetadata | null,
      projectId: feedback.projectId,
      dashboardUrl,
      videoId: feedback.videoId,
      videoTitle: feedback.video?.title,
      startMs: feedback.startMs,
      endMs: feedback.endMs,
      frameX: feedback.frameX,
      frameY: feedback.frameY,
      frameWidth: feedback.frameWidth,
      frameHeight: feedback.frameHeight,
      recording,
      narratedRecordingRemoved: isNarratedRecordingRemoved(feedback),
    });

    const created = await client.createIssue({
      teamId: link.teamId,
      title,
      description,
      labelIds: validLabels.length > 0 ? validLabels : undefined,
      priority: link.defaultPriority,
      stateId: resolved.stateId,
    });

    const issue = await created.issue;
    if (!issue) {
      throw new LinearRequestError(
        "Linear createIssue did not return an issue.",
      );
    }

    const stateRef = await issue.state;
    const stateType = stateRef?.type ?? resolved.stateType;

    const mirrored = isLinearStateTypeMirroring(stateType, status);

    const healthUpdate: { linkHealthIssue?: string } = {};
    if (resolved.fellBack) healthUpdate.linkHealthIssue = "stale_default_state";
    else if (droppedCount > 0) healthUpdate.linkHealthIssue = "stale_label";

    await createIssueLink({
      link: {
        tracker: "linear",
        data: {
          feedbackId: feedback.id,
          projectLinearLinkId: link.id,
          issueId: issue.id,
          issueIdentifier: issue.identifier,
          issueUrl: issue.url,
          issueStateId: stateRef?.id ?? resolved.stateId,
          issueStateType: stateType,
          // A Feedback whose state the team cannot express starts pending
          // (ADR-0025).
          mirroredStatus: mirrored ? status : null,
        },
      },
      actor: toIssueLinkActor(
        event.name === "feedback/integration-issue-requested"
          ? event.data.userId
          : undefined,
      ),
    });
    if (healthUpdate.linkHealthIssue) {
      await prisma.projectLinearLink.update({
        where: { id: link.id },
        data: healthUpdate,
      });
    }

    if (!mirrored) {
      await convergeTracker(
        { feedbackId: feedback.id },
        linearTrackerAdapter(prisma),
        prismaStatusConvergence(prisma, { awaitEvents: true }),
      );
    }

    return { issueId: issue.id, issueIdentifier: issue.identifier };
  },
);

function readFeedback(feedbackId: string) {
  return prisma.feedback.findUnique({
    where: { id: feedbackId },
    include: {
      project: {
        include: {
          linearLink: { include: { linearInstallation: true } },
        },
      },
      reviewer: { select: { name: true } },
      video: { select: { title: true } },
      screenshot: { select: { key: true, bucket: true } },
      recording: { select: { key: true } },
      linearIssueLink: { select: { id: true } },
      // The title reads the stored first sentence, never the sentences.
      transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
    },
  });
}
