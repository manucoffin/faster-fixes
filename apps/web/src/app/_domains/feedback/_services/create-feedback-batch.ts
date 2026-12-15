import {
  checkResourceLimit,
  resolveOrganizationPlan,
} from "@/server/auth/subscription";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toActivityEntryRow } from "../_helpers/activity-actor";
import { readPageSelection } from "../_helpers/read-page-selection";
import type { FeedbackStatus } from "../_types/feedback-status";
import {
  DEFAULT_IMPORT_REVIEWER_NAME,
  upsertImportReviewer,
} from "./upsert-import-reviewer";

/** One imported Feedback, as v1 and v2 both hand it over once parsed. */
export type FeedbackBatchItem = {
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
};

type CreateFeedbackBatchInput = {
  /** The internal id of the Project the batch goes into. */
  projectId: string;
  /** The Projects the API token's coverage reaches: the write's whole scope. */
  projectIds: string[];
  /** The token's Organization: the Plan the batch is measured against. */
  organizationId: string;
  /** The calling API token: the Actor of each `feedback.created` entry. */
  apiToken: { id: string; name: string };
  reviewerName?: string;
  source?: string;
  items: FeedbackBatchItem[];
};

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
    apiToken,
    reviewerName,
    source,
    items,
  }: CreateFeedbackBatchInput,
  db: typeof prisma = prisma,
) {
  if (!projectIds.includes(projectId)) {
    // No period: this copy is the published agent API contract.
    throw new NotFoundError("Project not found");
  }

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

  const created = await db.$transaction(
    items.map((item) => {
      const baseMetadata = withoutAreaSelection(item);
      const metadata: Prisma.InputJsonObject = source
        ? { ...baseMetadata, source }
        : baseMetadata;
      const hasMetadata = Object.keys(metadata).length > 0;

      return db.feedback.create({
        data: {
          projectId,
          reviewerId: reviewer.id,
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
          activityEntries: {
            create: {
              ...toActivityEntryRow(
                "feedback.created",
                { origin: "import" },
                { kind: "api", apiTokenId: apiToken.id },
                apiToken.name,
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
    }),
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
