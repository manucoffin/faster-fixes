import { toLegacyFeedbackStatus } from "@/app/_domains/feedback";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import {
  parentAttachmentsSelect,
  toSignedAttachmentRead,
} from "@/app/_domains/feedback/_services/_attachment-read";
import { prisma } from "@workspace/db";
import { isReviewersOwn } from "../_helpers/is-reviewers-own";
import { formatNarratedRecording } from "../_helpers/format-narrated-recording";
import {
  formatWidgetAttachments,
  WIDGET_ATTACHMENT_URL_EXPIRES_IN,
} from "../_helpers/format-widget-attachments";

type ListFeedbacksInput = {
  projectId: string;
  /** The page the widget is open on. Omitted → the whole Project. */
  pageUrl?: string;
  /** The Reviewer of the token, or `null` for a visitor of an Open origin. */
  reviewerId: string | null;
  /** The Project's Shared review setting. */
  sharedReview: boolean;
};

/**
 * The Feedback a Reviewer sees in the widget, newest first, each with a signed
 * screenshot URL and its Attachments, which follow it: where Shared review
 * hides a Feedback, its Attachments are hidden with it. The caller has already resolved the Project, matched the
 * origin and checked the Reviewer token. With Shared review on, that is every
 * Feedback of the Project; off, only the Reviewer's own, never an imported one,
 * and nothing hints at the others. A visitor, who owns nothing, reads every
 * Feedback with Shared review on, none with it off, and no Feedback is theirs.
 */
export async function listFeedbacks({
  projectId,
  pageUrl,
  reviewerId,
  sharedReview,
}: ListFeedbacksInput) {
  // Shared review off leaves a Reviewer their own Feedback, and a visitor none.
  const ownOnly = sharedReview ? null : reviewerId;
  if (!sharedReview && !ownOnly) return [];

  const feedbackList = await prisma.feedback.findMany({
    where: {
      projectId,
      ...(pageUrl ? { pageUrl } : {}),
      // An import may attribute its Feedback to a Widget Reviewer of the same
      // name, so the origin is excluded as well.
      ...(ownOnly ? { reviewerId: ownOnly, origin: { not: "import" } } : {}),
    },
    orderBy: { createdAt: "desc" },
    // Keep the heavy Diagnostic Trail out of the widget's hot read path, and
    // Custom metadata and Awaiting reply away from Reviewers (ADR-0018).
    omit: {
      diagnosticTrail: true,
      customMetadata: true,
      awaitingReplySince: true,
      replyAnsweredAt: true,
    },
    include: {
      reviewer: { select: { id: true, name: true } },
      screenshot: { select: { key: true, provider: true, bucket: true } },
      attachments: parentAttachmentsSelect,
    },
  });

  return Promise.all(
    feedbackList.map(async (f) => ({
      id: f.id,
      // The Widget reads the legacy Status words (`@fasterfixes/core`).
      status: toLegacyFeedbackStatus(f.status),
      comment: f.description,
      pageUrl: f.pageUrl,
      clickX: f.clickX,
      clickY: f.clickY,
      selector: f.selector,
      screenshotUrl: f.screenshot
        ? await getSignedAssetUrl(f.screenshot)
        : null,
      metadata: f.metadata,
      reviewer: f.reviewer,
      createdAt: f.createdAt,
      narratedRecording: formatNarratedRecording(f),
      own: reviewerId ? isReviewersOwn(f, reviewerId) : false,
      ...formatWidgetAttachments(
        await Promise.all(
          f.attachments.map((attachment) =>
            toSignedAttachmentRead(
              attachment,
              WIDGET_ATTACHMENT_URL_EXPIRES_IN,
            ),
          ),
        ),
      ),
    })),
  );
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
