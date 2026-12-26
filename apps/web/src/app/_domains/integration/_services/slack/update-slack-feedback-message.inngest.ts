import {
  buildFeedbackBlocks,
  readFeedbackActor,
} from "../../_helpers/slack/build-feedback-blocks";
import { buildFeedbackDashboardUrl } from "@/app/_domains/feedback";
import { decryptSlackToken } from "./token-crypto";
import { matchUnhealthySlackError } from "../../_helpers/slack/match-unhealthy-error";
import { getFreshScreenshotUrl } from "./get-fresh-screenshot-url";
import { updateMessage } from "./slack-client";
import { hasIntegrationInPlan } from "../has-integration-in-plan";
import {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  readTitleFirstSentence,
} from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import { inngest } from "@/server/inngest";
import { feedbackStatusChangedEvent } from "@/server/inngest/events";

export const updateSlackFeedbackMessage = inngest.createFunction(
  {
    id: "update-slack-feedback-message",
    retries: 3,
    concurrency: { key: "event.data.feedbackId", limit: 1 },
    triggers: [{ event: feedbackStatusChangedEvent }],
  },
  async ({ event }) => {
    const { feedbackId, newStatus } = event.data;

    const message = await prisma.feedbackSlackMessage.findUnique({
      where: { feedbackId },
    });

    // No-op when the feedback was never posted to Slack.
    if (!message) return { skipped: "no_slack_message" };

    const feedback = await prisma.feedback.findUnique({
      where: { id: feedbackId },
      include: {
        reviewer: { select: { name: true } },
        video: { select: { title: true } },
        screenshot: { select: { key: true, bucket: true, provider: true } },
        // The title reads the stored first sentence, never the sentences.
        transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
        project: {
          include: {
            slackLink: { include: { installation: true } },
          },
        },
      },
    });

    if (!feedback) return { skipped: "feedback_not_found" };

    const link = feedback.project.slackLink;
    if (!link) return { skipped: "no_slack_link" };
    if (!link.enabled) return { skipped: "slack_link_disabled" };
    if (!link.linkHealthy) return { skipped: "slack_link_unhealthy" };

    // On a Plan without the Integration the link is kept and nothing goes
    // through it: the message keeps the Status it last showed.
    if (
      !(await hasIntegrationInPlan(feedback.project.organizationId, "slack"))
    ) {
      return { skipped: "slack_not_in_plan" };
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
      status: newStatus,
      actor: readFeedbackActor(event.data),
      dashboardUrl: buildFeedbackDashboardUrl(feedback),
      // Read at each build, so a rebuild drops the button after a removal and
      // adds it for a Recording that came in late.
      playerUrl: feedback.recordingId
        ? buildFeedbackDashboardUrl(feedback, { player: true })
        : null,
      screenshotUrl,
    });

    try {
      await updateMessage({
        botToken,
        channel: message.channelId,
        ts: message.messageTs,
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

    await prisma.feedbackSlackMessage.update({
      where: { id: message.id },
      data: { lastSyncAt: new Date() },
    });

    return { updated: true };
  },
);
