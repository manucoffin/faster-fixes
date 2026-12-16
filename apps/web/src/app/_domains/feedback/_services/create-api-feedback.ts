import { inngest } from "@/server/inngest";
import { buildEvent, feedbackCreatedEvent } from "@/server/inngest/events";
import { resolveOrganizationPlan } from "@/server/auth/subscription";
import { BadRequestError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import {
  FeedbackReviewerInactiveError,
  FeedbackReviewerNotAllowedError,
} from "../_helpers/feedback-reviewer-refusal";
import { readPageSelection } from "../_helpers/read-page-selection";
import { assertAttachable, attachAttachments } from "./_attachment-attach";
import {
  type FeedbackTriageAtCreation,
  readTriageReferences,
  toTriageCreateData,
} from "./_triage-at-creation";

type CreateApiFeedbackInput = FeedbackTriageAtCreation & {
  /** The Reviewer who gave the report: the Project is theirs. */
  reviewerId: string;
  /** The Projects the API token's coverage reaches: the write's whole scope. */
  projectIds: string[];
  /** The token's Organization: the Plan the creation is measured against. */
  organizationId: string;
  /** The calling API token: the Actor of the `feedback.created` entry. */
  apiToken: { id: string; name: string };
  /** May be empty when the Feedback carries at least one Attachment. */
  description: string;
  pageUrl: string;
  selector?: string;
  clickX?: number;
  clickY?: number;
  browserName?: string;
  browserVersion?: string;
  os?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  metadata?: Record<string, unknown>;
  /** Ready, unattached Attachments the calling token uploaded, five at most. */
  attachmentIds?: string[];
};

type CreateApiFeedbackDependencies = {
  db: typeof prisma;
  /** Announces the creation to the Trackers and the Notification channels. */
  sendCreatedEvent: (feedbackId: string) => Promise<unknown>;
};

/**
 * Records a report a known Reviewer gave by another way, under their name, as
 * if it came from the Widget: it is announced to the Trackers and the
 * Notification channels and keeps its Feedback link. Not an import, so it
 * starts `new`, now.
 *
 * A Plan limit is not a domain error: it comes back as data, so the API
 * answers with the counters it publishes.
 */
export async function createApiFeedback(
  {
    reviewerId,
    projectIds,
    organizationId,
    apiToken,
    attachmentIds = [],
    assigneeId,
    labelIds,
    priority,
    dueDate,
    ...fields
  }: CreateApiFeedbackInput,
  {
    db = prisma,
    sendCreatedEvent = sendFeedbackCreatedEvent,
  }: Partial<CreateApiFeedbackDependencies> = {},
) {
  const reviewer = await db.reviewer.findFirst({
    where: { id: reviewerId, projectId: { in: projectIds } },
    select: {
      id: true,
      projectId: true,
      isActive: true,
      createdVia: true,
      videoId: true,
    },
  });
  // No period: this copy is the published agent API contract.
  if (!reviewer) throw new NotFoundError("Reviewer not found");
  if (
    reviewer.videoId !== null ||
    reviewer.createdVia === "video" ||
    reviewer.createdVia === "import"
  ) {
    throw new FeedbackReviewerNotAllowedError();
  }
  if (!reviewer.isActive) throw new FeedbackReviewerInactiveError();

  if (fields.description.trim().length === 0 && attachmentIds.length === 0) {
    throw new BadRequestError("Write a description, or attach an Attachment.");
  }

  const attaching = {
    attachmentIds,
    uploader: { kind: "api" as const, apiTokenId: apiToken.id },
    organizationId,
  };
  await assertAttachable(db, attaching);

  const triageValues = { assigneeId, labelIds, priority, dueDate };
  const triage = toTriageCreateData(
    triageValues,
    await readTriageReferences(db, organizationId, [triageValues]),
  );

  const plan = await resolveOrganizationPlan(organizationId, db);
  const limit = plan.limits.feedbacks;
  if (limit !== Infinity) {
    const current = await db.feedback.count({
      where: { project: { organizationId } },
    });
    if (current >= limit) {
      return { limitExceeded: true as const, current, limit };
    }
  }

  const metadata = withoutAreaSelection(fields);
  const feedback = await db.$transaction(async (tx) => {
    const created = await tx.feedback.create({
      data: {
        projectId: reviewer.projectId,
        reviewerId: reviewer.id,
        origin: "api",
        status: "new",
        description: fields.description,
        pageUrl: fields.pageUrl,
        selector: fields.selector,
        clickX: fields.clickX,
        clickY: fields.clickY,
        browserName: fields.browserName,
        browserVersion: fields.browserVersion,
        os: fields.os,
        viewportWidth: fields.viewportWidth,
        viewportHeight: fields.viewportHeight,
        metadata,
        // No entry of their own: `feedback.created` is enough.
        ...triage,
        activityEntries: {
          create: toActivityEntryRow(
            "feedback.created",
            { origin: "api" },
            { kind: "api", apiTokenId: apiToken.id },
            apiToken.name,
          ),
        },
      },
      select: { id: true },
    });
    await attachAttachments(tx, {
      ...attaching,
      parent: { feedbackId: created.id },
    });
    return created;
  });

  // Sent once the Feedback exists, and never on a refusal. Awaited, so the
  // caller's answer means the Trackers were told; a lost event is a failed
  // send, not a failed creation.
  await sendCreatedEvent(feedback.id).catch(() => {});

  return { limitExceeded: false as const, feedback };
}

function sendFeedbackCreatedEvent(feedbackId: string) {
  return inngest.send(buildEvent(feedbackCreatedEvent, { feedbackId }));
}

// An area geometry would make the selector read as a container (ADR-0026),
// so the API creates an element Selection only, as an import does.
function withoutAreaSelection({
  selector,
  metadata,
}: Pick<CreateApiFeedbackInput, "selector" | "metadata">):
  | Prisma.InputJsonObject
  | undefined {
  if (!metadata || Object.keys(metadata).length === 0) return undefined;
  if (
    readPageSelection({ selector: selector ?? null, metadata }).form !== "area"
  ) {
    return metadata as Prisma.InputJsonObject;
  }
  const { selection: _area, ...rest } = metadata;
  return Object.keys(rest).length > 0
    ? (rest as Prisma.InputJsonObject)
    : undefined;
}

export type CreateApiFeedbackOutput = Awaited<
  ReturnType<typeof createApiFeedback>
>;
