import { buildFeedbackBlocks } from "../../_helpers/slack/build-feedback-blocks";
import { buildFeedbackDashboardUrl } from "@/app/_domains/feedback";
import { decryptSlackToken } from "./token-crypto";
import { matchUnhealthySlackError } from "../../_helpers/slack/match-unhealthy-error";
import { getFreshScreenshotUrl } from "./get-fresh-screenshot-url";
import { postMessage } from "./slack-client";
import { findAwaitedFeedback } from "../../_helpers/find-awaited-feedback";
import { hasIntegrationInPlan } from "../has-integration-in-plan";
import {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  readTitleFirstSentence,
} from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import { inngest } from "@/server/inngest";
import { feedbackCreatedEvent } from "@/server/inngest/events";

export const notifySlackFeedbackCreated = inngest.createFunction(
  {
    id: "notify-slack-feedback-created",
    retries: 3,
    concurrency: { key: "event.data.feedbackId", limit: 1 },
    triggers: [{ event: feedbackCreatedEvent }],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;

    const found = await readFeedback(feedbackId);

    if (!found) return { skipped: "feedback_not_found" };

    // Idempotency: never post twice for the same feedback.
    if (found.slackMessage) {
      return { skipped: "slack_message_already_exists" };
    }

    const link = found.project.slackLink;
    if (!link) return { skipped: "no_slack_link" };
    if (!link.enabled) return { skipped: "slack_link_disabled" };
    if (!link.linkHealthy) return { skipped: "slack_link_unhealthy" };

    // On a Plan without the Integration the link is kept and nothing goes
    // through it. Read once: a run past this point goes to its end.
    if (!(await hasIntegrationInPlan(found.project.organizationId, "slack"))) {
      return { skipped: "slack_not_in_plan" };
    }

    const feedback = await findAwaitedFeedback({
      event,
      step,
      feedback: found,
      readFeedback: () => readFeedback(feedbackId),
    });
    if (!feedback) return { skipped: "feedback_not_found" };
    if (feedback.slackMessage) {
      return { skipped: "slack_message_already_exists" };
    }

    const botToken = decryptSlackToken(link.installation.botToken);
    const screenshotUrl = await getFreshScreenshotUrl(feedback);

    const { blocks, text } = buildFeedbackBlocks({
      feedback: {
        reviewerName: feedback.reviewer.name,
        description: feedback.description,
        recordingDurationMs: feedback.recordingDurationMs,
        recordingForm: feedback.recordingForm,
        firstSentence: readTitleFirstSentence(feedback.transcript),
        pageUrl: feedback.pageUrl,
        browserName: feedback.browserName,
        os: feedback.os,
        videoId: feedback.videoId,
        videoTitle: feedback.video?.title,
        startMs: feedback.startMs,
        endMs: feedback.endMs,
        frameX: feedback.frameX,
        frameY: feedback.frameY,
        frameWidth: feedback.frameWidth,
        frameHeight: feedback.frameHeight,
      },
      status: "new",
      // A freshly submitted feedback has no automated action yet.
      actor: "human",
      dashboardUrl: buildFeedbackDashboardUrl(feedback),
      // Read at each build, so a rebuild drops the button after a removal and
      // adds it for a Recording that came in late.
      playerUrl: feedback.recordingId
        ? buildFeedbackDashboardUrl(feedback, { player: true })
        : null,
      screenshotUrl,
    });

    let result: { ts: string; channel: string };
    try {
      result = await postMessage({
        botToken,
        channel: link.channelId,
        blocks,
        text,
      });
    } catch (error) {
      const healthIssue = matchUnhealthySlackError(error);
      if (!healthIssue) throw error; // transient: let Inngest retry

      await prisma.projectSlackLink.update({
        where: { id: link.id },
        data: { linkHealthy: false, healthIssue },
      });
      return { skipped: "slack_link_marked_unhealthy" };
    }

    await prisma.feedbackSlackMessage.create({
      data: {
        feedbackId: feedback.id,
        projectSlackLinkId: link.id,
        channelId: result.channel,
        messageTs: result.ts,
      },
    });

    return { posted: true, messageTs: result.ts };
  },
);

function readFeedback(feedbackId: string) {
  return prisma.feedback.findUnique({
    where: { id: feedbackId },
    include: {
      reviewer: { select: { name: true } },
      video: { select: { title: true } },
      screenshot: { select: { key: true, bucket: true, provider: true } },
      // The title reads the stored first sentence, never the sentences.
      transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
      recording: { select: { id: true } },
      slackMessage: { select: { id: true } },
      project: {
        include: {
          slackLink: { include: { installation: true } },
        },
      },
    },
  });
}
