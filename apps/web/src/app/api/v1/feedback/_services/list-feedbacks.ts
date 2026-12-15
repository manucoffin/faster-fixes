import { toLegacyFeedbackStatus } from "@/app/_domains/feedback";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { prisma } from "@workspace/db";
import { formatNarratedRecording } from "../_helpers/format-narrated-recording";

type ListFeedbacksInput = {
  projectId: string;
  /** The page the widget is open on. Omitted → the whole Project. */
  pageUrl?: string;
};

/**
 * The Feedback a Reviewer sees in the widget, newest first, each with a signed
 * screenshot URL. The caller has already resolved the Project, matched the
 * origin and checked the Reviewer token, so this read applies no access rule of
 * its own.
 */
export async function listFeedbacks({
  projectId,
  pageUrl,
}: ListFeedbacksInput) {
  const feedbackList = await prisma.feedback.findMany({
    where: {
      projectId,
      ...(pageUrl ? { pageUrl } : {}),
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
    })),
  );
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
