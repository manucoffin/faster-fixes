import {
  toActivityEntryRow,
  toLegacyFeedbackStatus,
} from "@/app/_domains/feedback";
import {
  assertAttachable,
  attachAttachments,
} from "@/app/_domains/feedback/_services/_attachment-attach";
import {
  parentAttachmentsSelect,
  toSignedAttachmentRead,
} from "@/app/_domains/feedback/_services/_attachment-read";
import { inngest } from "@/server/inngest";
import { buildEvent, feedbackCreatedEvent } from "@/server/inngest/events";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { normalizeCustomMetadata } from "@fasterfixes/core";
import { prisma } from "@workspace/db";
import {
  formatWidgetAttachments,
  WIDGET_ATTACHMENT_URL_EXPIRES_IN,
} from "../_helpers/format-widget-attachments";
import type { CreateFeedbackInput } from "./create-feedback.schema";

type CreateFeedbackServiceInput = {
  projectId: string;
  /** The Project's Organization: an upload of another one does not exist. */
  organizationId: string;
  reviewerId: string;
  /** Kept on the `feedback.created` Activity entry as its Actor's name. */
  reviewerName: string;
  /** Set only when the widget sent a screenshot and its upload succeeded. */
  screenshotId?: string;
  data: CreateFeedbackInput;
};

/**
 * Records a Feedback a Reviewer submitted through the widget and announces it
 * to the Integrations. The caller has already resolved the Project, matched the
 * origin, checked the Reviewer token and the Plan limit, so this write applies
 * no access rule of its own but that of attaching: the Attachments named are
 * ready uploads of this very Reviewer, attached in the creation, so the
 * Feedback is complete when it exists. One that is not throws before anything
 * is written.
 */
export async function createFeedback({
  projectId,
  organizationId,
  reviewerId,
  reviewerName,
  screenshotId,
  data,
}: CreateFeedbackServiceInput) {
  const customMetadata = data.customMetadata
    ? normalizeCustomMetadata(data.customMetadata).customMetadata
    : {};

  const attaching = {
    attachmentIds: data.attachments ?? [],
    uploader: { kind: "reviewer" as const, reviewerId },
    organizationId,
  };
  await assertAttachable(prisma, attaching);

  const feedback = await prisma.$transaction(async (tx) => {
    const created = await tx.feedback.create({
      data: {
        projectId,
        reviewerId,
        origin: "widget",
        description: data.comment,
        pageUrl: data.pageUrl,
        clickX: data.clickX,
        clickY: data.clickY,
        selector: data.selector,
        browserName: data.browserName,
        browserVersion: data.browserVersion,
        os: data.os,
        viewportWidth: data.viewportWidth,
        viewportHeight: data.viewportHeight,
        metadata: data.metadata,
        diagnosticTrail: data.diagnosticTrail,
        // Left unset (stored as null) when no pair survives normalisation.
        customMetadata:
          Object.keys(customMetadata).length > 0 ? customMetadata : undefined,
        screenshotId,
        activityEntries: {
          create: toActivityEntryRow(
            "feedback.created",
            { origin: "widget" },
            { kind: "reviewer", reviewerId },
            reviewerName,
          ),
        },
      },
      // Awaiting reply is never selected on a path that serves a Reviewer.
      omit: { awaitingReplySince: true, replyAnsweredAt: true },
      include: {
        reviewer: { select: { id: true, name: true } },
        screenshot: { select: { key: true, provider: true, bucket: true } },
      },
    });
    await attachAttachments(tx, {
      ...attaching,
      parent: { feedbackId: created.id },
    });
    if (attaching.attachmentIds.length === 0) {
      return { ...created, attachments: [] };
    }
    const attachments = await tx.attachment.findMany({
      ...parentAttachmentsSelect,
      where: { ...parentAttachmentsSelect.where, feedbackId: created.id },
    });
    return { ...created, attachments };
  });

  // Fire-and-forget: a Tracker or a Notification channel that is slow or down
  // must not hold up the widget's answer.
  inngest
    .send(
      buildEvent(feedbackCreatedEvent, {
        feedbackId: feedback.id,
        ...(data.recordingFollows && { recordingFollows: true }),
      }),
    )
    .catch(() => {});

  const screenshotUrl = feedback.screenshot
    ? await getSignedAssetUrl(feedback.screenshot)
    : null;

  return {
    id: feedback.id,
    status: toLegacyFeedbackStatus(feedback.status),
    comment: feedback.description,
    pageUrl: feedback.pageUrl,
    clickX: feedback.clickX,
    clickY: feedback.clickY,
    selector: feedback.selector,
    screenshotUrl,
    metadata: feedback.metadata,
    reviewer: feedback.reviewer,
    createdAt: feedback.createdAt,
    // Created by the Reviewer of the token, so always theirs.
    own: true,
    ...formatWidgetAttachments(
      await Promise.all(
        feedback.attachments.map((attachment) =>
          toSignedAttachmentRead(attachment, WIDGET_ATTACHMENT_URL_EXPIRES_IN),
        ),
      ),
    ),
  };
}

export type CreateFeedbackOutput = Awaited<ReturnType<typeof createFeedback>>;
