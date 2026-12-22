import {
  checkResourceLimit,
  resolveOrganizationPlan,
} from "@/server/auth/subscription";
import { NotFoundError } from "@/server/errors/domain-errors";
import { BadRequestError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import {
  AttachmentNotAttachableError,
  BatchItemAttachmentError,
} from "../_helpers/attachment-refusal";
import { readPageSelection } from "../_helpers/read-page-selection";
import {
  BatchItemTriageError,
  isTriageRefusal,
} from "../_helpers/triage-refusal";
import type { ActorOf } from "../_types/actor";
import type { FeedbackStatus } from "../_types/feedback-status";
import { assertAttachable, attachAttachments } from "./_attachment-attach";
import { readMembership } from "./_comment-writer";
import {
  type FeedbackTriageAtCreation,
  readTriageReferences,
  toTriageCreateData,
} from "./_triage-at-creation";
import {
  DEFAULT_IMPORT_REVIEWER_NAME,
  upsertImportReviewer,
} from "./upsert-import-reviewer";

/**
 * One imported Feedback, as v1 and v2 both hand it over once parsed. Only v2
 * carries the triage fields.
 */
export type FeedbackBatchItem = FeedbackTriageAtCreation & {
  /** May be empty when the item carries at least one Attachment. */
  description: string;
  pageUrl: string;
  status?: FeedbackStatus;
  selector?: string;
  clickX?: number;
  clickY?: number;
  browserName?: string;
  browserVersion?: string;
  os?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  /** ISO 8601: the date the source tool recorded, kept on migration. */
  createdAt?: string;
  metadata?: Record<string, unknown>;
  /** Ready, unattached Attachments the calling token uploaded, five at most. */
  attachmentIds?: string[];
};

const BATCH_TRANSACTION_TIMEOUT_MS = 30_000;

type CreateFeedbackBatchInput = {
  /** The internal id of the Project the batch goes into. */
  projectId: string;
  /** The Projects the caller reaches: the write's whole scope. */
  projectIds: string[];
  /** The caller's Organization: the Plan the batch is measured against. */
  organizationId: string;
  reviewerName?: string;
  source?: string;
  items: FeedbackBatchItem[];
} & FeedbackBatchImporter;

/**
 * Who imports, the Actor of each `feedback.created` entry: an API token, or a
 * Member of the Organization through an MCP connection.
 */
type FeedbackBatchImporter =
  | { apiToken: { id: string; name: string } }
  | { member: { userId: string; clientName: string } };

/** The importer's Actor and the name its entries keep a copy of. */
async function readImporter(
  db: typeof prisma,
  organizationId: string,
  importer: FeedbackBatchImporter,
): Promise<{ actor: ActorOf<"api" | "user">; name: string }> {
  if ("apiToken" in importer) {
    const { id, name } = importer.apiToken;
    return { actor: { kind: "api", apiTokenId: id }, name };
  }
  const { userId, clientName } = importer.member;
  const { name } = await readMembership(db, organizationId, userId);
  return { actor: { kind: "user", userId, clientName }, name };
}

/**
 * Imports a batch of Feedback into one Project, all or nothing (used for
 * migrating from other tools like BugHerd, Marker.io, Userback, Usersnap).
 * Skips the `feedback/created` Inngest event so imports don't fan out into
 * integrations (e.g. opening hundreds of GitHub issues) or Webhooks.
 *
 * A Plan limit is not a domain error: it comes back as data, so each API
 * version answers with its own contract and the counters it publishes.
 */
export async function createFeedbackBatch(
  {
    projectId,
    projectIds,
    organizationId,
    reviewerName,
    source,
    items,
    ...importer
  }: CreateFeedbackBatchInput,
  db: typeof prisma = prisma,
) {
  if (!projectIds.includes(projectId)) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Project not found");
  }

  items.forEach((item, itemIndex) => {
    if (
      item.description.trim().length === 0 &&
      (item.attachmentIds ?? []).length === 0
    ) {
      throw new BadRequestError(
        `Item ${itemIndex} has neither a description nor an Attachment.`,
      );
    }
  });

  const { actor: uploader, name } = await readImporter(
    db,
    organizationId,
    importer,
  );
  await assertBatchAttachable(db, { items, uploader, organizationId });
  const triageData = await readBatchTriage(db, organizationId, items);

  // Reject the whole batch upfront if it would cross the plan limit, so the
  // caller can split or upgrade rather than landing in a half-imported state.
  const plan = await resolveOrganizationPlan(organizationId, db);
  const limit = plan.limits.feedbacks;
  if (limit !== Infinity) {
    const current = await db.feedback.count({
      where: { project: { organizationId } },
    });
    if (current + items.length > limit) {
      return {
        limitExceeded: true as const,
        current,
        limit,
        requested: items.length,
      };
    }
  }

  const reviewer = await upsertImportReviewer(
    projectId,
    reviewerName ?? DEFAULT_IMPORT_REVIEWER_NAME,
    db,
  );

  // Interactive, so each item's Attachments are attached in the import's
  // transaction; one row at a time, hence a ceiling above Prisma's 5 seconds.
  const created = await db.$transaction(
    async (tx) => {
      const rows = [];
      for (const [itemIndex, item] of items.entries()) {
        const row = await createImportedFeedback(tx, item, {
          triage: triageData[itemIndex],
          projectId,
          reviewerId: reviewer.id,
          source,
          importer: { actor: uploader, name },
        });
        await attachAttachments(tx, {
          attachmentIds: item.attachmentIds ?? [],
          uploader,
          organizationId,
          parent: { feedbackId: row.id },
        });
        rows.push(row);
      }
      return rows;
    },
    { timeout: BATCH_TRANSACTION_TIMEOUT_MS },
  );

  // Tell the caller whether they're now at the cap so they know to pause
  // before queuing another batch.
  const postCheck = await checkResourceLimit(organizationId, "feedbacks", db);

  // `projectId` and the reviewer travel back so the boundary can name both in
  // its access log without resolving them a second time.
  return {
    limitExceeded: false as const,
    projectId,
    feedbacks: created,
    reviewer: { id: reviewer.id, name: reviewer.name },
    atLimit: !postCheck.allowed,
  };
}

/** One imported Feedback with its `feedback.created` entry, by the importer. */
function createImportedFeedback(
  tx: Pick<Prisma.TransactionClient, "feedback">,
  item: FeedbackBatchItem,
  {
    triage,
    projectId,
    reviewerId,
    source,
    importer,
  }: {
    triage: ReturnType<typeof toTriageCreateData> | undefined;
    projectId: string;
    reviewerId: string;
    source: string | undefined;
    importer: { actor: ActorOf<"api" | "user">; name: string };
  },
) {
  const baseMetadata = withoutAreaSelection(item);
  const metadata: Prisma.InputJsonObject = source
    ? { ...baseMetadata, source }
    : baseMetadata;
  const hasMetadata = Object.keys(metadata).length > 0;

  return tx.feedback.create({
    data: {
      projectId,
      reviewerId,
      origin: "import",
      description: item.description,
      pageUrl: item.pageUrl,
      status: item.status ?? "new",
      selector: item.selector,
      clickX: item.clickX,
      clickY: item.clickY,
      browserName: item.browserName,
      browserVersion: item.browserVersion,
      os: item.os,
      viewportWidth: item.viewportWidth,
      viewportHeight: item.viewportHeight,
      metadata: hasMetadata ? metadata : undefined,
      createdAt: item.createdAt ? new Date(item.createdAt) : undefined,
      // No entry of their own: `feedback.created` is enough.
      ...triage,
      activityEntries: {
        create: {
          ...toActivityEntryRow(
            "feedback.created",
            { origin: "import" },
            importer.actor,
            importer.name,
          ),
          // Dated like the Feedback, so a migrated one opens its timeline.
          createdAt: item.createdAt ? new Date(item.createdAt) : undefined,
        },
      },
    },
    select: {
      id: true,
      status: true,
      description: true,
      pageUrl: true,
      createdAt: true,
    },
  });
}

/**
 * Checks every item's triage fields against the Organization before anything
 * is written, so one bad value rejects the whole batch, pointed at by item.
 */
async function readBatchTriage(
  db: Pick<typeof prisma, "member" | "label">,
  organizationId: string,
  items: FeedbackBatchItem[],
) {
  const references = await readTriageReferences(db, organizationId, items);
  return items.map((item, itemIndex) => {
    try {
      return toTriageCreateData(item, references);
    } catch (error) {
      if (isTriageRefusal(error)) {
        throw new BatchItemTriageError(error, itemIndex);
      }
      throw error;
    }
  });
}

/**
 * Checks every item's Attachments before anything is written, so one id that
 * cannot be attached rejects the whole batch, pointed at by item. An id may
 * appear once in the whole batch: a second item naming it is refused as
 * already attached.
 */
async function assertBatchAttachable(
  db: Pick<typeof prisma, "attachment">,
  {
    items,
    uploader,
    organizationId,
  }: {
    items: FeedbackBatchItem[];
    uploader: ActorOf<"api" | "user">;
    organizationId: string;
  },
) {
  const claimed = new Set<string>();
  for (const [itemIndex, item] of items.entries()) {
    const attachmentIds = item.attachmentIds ?? [];
    const repeated = attachmentIds.findIndex((id) => claimed.has(id));
    if (repeated !== -1) {
      throw new BatchItemAttachmentError(
        new AttachmentNotAttachableError(
          "attachment_already_attached",
          repeated,
        ),
        itemIndex,
      );
    }
    await assertAttachable(db, {
      attachmentIds,
      uploader,
      organizationId,
    }).catch((error: unknown) => {
      if (error instanceof AttachmentNotAttachableError) {
        throw new BatchItemAttachmentError(error, itemIndex);
      }
      throw error;
    });
    attachmentIds.forEach((id) => claimed.add(id));
  }
}

export type CreateFeedbackBatchOutput = Awaited<
  ReturnType<typeof createFeedbackBatch>
>;

// Agents cannot create an area Feedback: an area geometry would make the
// selector read as a container (ADR-0026), so it is dropped.
function withoutAreaSelection({
  selector,
  metadata,
}: FeedbackBatchItem): Prisma.InputJsonObject {
  if (!metadata) return {};
  if (
    readPageSelection({ selector: selector ?? null, metadata }).form !== "area"
  ) {
    return metadata as Prisma.InputJsonObject;
  }
  const { selection: _area, ...rest } = metadata;
  return rest as Prisma.InputJsonObject;
}
