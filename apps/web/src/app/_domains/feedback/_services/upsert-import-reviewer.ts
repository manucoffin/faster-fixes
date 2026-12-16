import { prisma } from "@workspace/db";
import crypto from "crypto";

export const DEFAULT_IMPORT_REVIEWER_NAME = "Imported feedback";

/**
 * The Reviewer an import attributes its Feedback to: the import Reviewer
 * under that name, reactivated if it had been deactivated, or a new one. A
 * person or a Video Reviewer with the same name is never chosen, so an import
 * cannot attach Feedback to someone who did not write it.
 *
 * Named `upsert-` rather than `get-or-create-`: it writes, and a read verb
 * promises it does not.
 *
 * Imported reviewers never authenticate via the widget, but `reviewer.token`
 * is unique + required — generate an unguessable hashed value to fill it.
 */
export async function upsertImportReviewer(
  projectId: string,
  name: string,
  db: typeof prisma = prisma,
) {
  const existing = await db.reviewer.findFirst({
    where: { projectId, name, createdVia: "import" },
  });
  if (existing) {
    if (!existing.isActive) {
      return db.reviewer.update({
        where: { id: existing.id },
        data: { isActive: true },
      });
    }
    return existing;
  }

  const rawToken = `imported_${crypto.randomUUID()}`;
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  return db.reviewer.create({
    data: {
      projectId,
      name,
      createdVia: "import",
      token: tokenHash,
      isActive: true,
    },
  });
}

export type UpsertImportReviewerOutput = Awaited<
  ReturnType<typeof upsertImportReviewer>
>;
