import type { FeedbackStatus } from "@/app/_domains/feedback";
import {
  toAgentFeedbackItem,
  toAgentVideoBlock,
} from "@/app/_domains/feedback/_helpers/agent-feedback-serializer";
import {
  FEEDBACK_TITLE_TRANSCRIPT_SELECT,
  readTitleFirstSentence,
} from "@/app/_domains/feedback/_helpers/get-feedback-title";
import { summarizeFeedbackRecording } from "@/app/_domains/feedback/_helpers/read-cached-recording-steps";
import { NotFoundError } from "@/server/errors/domain-errors";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { prisma } from "@workspace/db";
import { resolveProjectId } from "../../_helpers/resolve-project-id";

type ListFeedbacksInput = {
  /** Public ID or internal ID, as the caller sent it. */
  project: string;
  /** The projects the Agent token's Organization owns: the read's whole scope. */
  organizationProjects: Array<{ id: string; publicId: string }>;
  status?: FeedbackStatus;
  pageUrl?: string;
  /** A Video of the resolved Project; the boundary keeps it exclusive with `pageUrl`. */
  videoId?: string;
};

export async function listFeedbacks(
  {
    project,
    organizationProjects,
    status,
    pageUrl,
    videoId,
  }: ListFeedbacksInput,
  db: typeof prisma = prisma,
) {
  const projectId = resolveProjectId(project, organizationProjects);

  if (!projectId) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Project not found");
  }

  const video = videoId
    ? await db.video.findFirst({
        where: { id: videoId, projectId },
        select: {
          id: true,
          title: true,
          filename: true,
          durationMs: true,
          width: true,
          height: true,
        },
      })
    : null;

  if (videoId && !video) {
    throw new NotFoundError("Video not found");
  }

  const feedbacks = await db.feedback.findMany({
    where: {
      projectId,
      ...(status ? { status } : {}),
      ...(pageUrl ? { pageUrl } : {}),
      ...(videoId ? { videoId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      reviewer: { select: { name: true } },
      video: { select: { title: true } },
      screenshot: { select: { key: true, provider: true, bucket: true } },
      transcript: { select: FEEDBACK_TITLE_TRANSCRIPT_SELECT },
    },
  });

  const items = await Promise.all(
    feedbacks.map(async (f) => {
      const item = toAgentFeedbackItem(
        f,
        f.screenshot ? await getSignedAssetUrl(f.screenshot) : null,
      );
      const narrated = f.recordingForm === "narrated";
      const summary = summarizeFeedbackRecording(f);
      return {
        ...item,
        // A narrated Trail can weigh 256 KB: a listing leaves it to
        // get_feedback, also once the Recording was removed.
        diagnosticTrail: narrated ? null : item.diagnosticTrail,
        recording: summary
          ? {
              ...summary,
              form: narrated ? ("narrated" as const) : ("automatic" as const),
              // The stored first sentence only, never the sentences (ADR-0028).
              firstSentence: narrated
                ? readTitleFirstSentence(f.transcript)
                : null,
            }
          : null,
        // Not part of the JSON item: the Markdown rendering names the Video
        // and says a narrated Recording was removed.
        videoTitle: f.video?.title ?? null,
        narratedRecordingRemoved: narrated && summary === null,
      };
    }),
  );

  // `projectId` travels back so the boundary can name the resolved Project in
  // its access log without resolving the identifier a second time.
  return {
    projectId,
    // Only a listing filtered on a Video opens with its block.
    video: video ? toAgentVideoBlock(video) : null,
    items,
  };
}

export type ListFeedbacksOutput = Awaited<ReturnType<typeof listFeedbacks>>;
