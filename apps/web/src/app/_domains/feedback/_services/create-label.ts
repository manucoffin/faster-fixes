import { prisma } from "@workspace/db";

import {
  LABELS_PER_ORGANIZATION,
  pickDefaultLabelColor,
  toLabelNameKey,
} from "../_helpers/feedback-label";
import {
  LabelLimitReachedError,
  LabelNameTakenError,
} from "../_helpers/label-refusal";
import { readMembership } from "./_comment-writer";
import { findLabelTakingName } from "./_label-name";
import type { CreateLabelInput } from "./create-label.schema";

/**
 * Creates a Label of the Organization, for any of its Members. The name is
 * unique whatever the case, and the Organization holds 100 Labels at most.
 * With no colour given, it takes the one its Labels use least.
 */
export async function createLabel(
  {
    organizationId,
    name,
    color,
    userId,
  }: CreateLabelInput & { userId: string },
  db: typeof prisma = prisma,
) {
  await readMembership(db, organizationId, userId);

  // 100 rows at most: the count, the colours and the names in one read.
  const existing = await db.label.findMany({
    where: { organizationId },
    select: { id: true, name: true, normalizedName: true, color: true },
  });
  if (existing.length >= LABELS_PER_ORGANIZATION) {
    throw new LabelLimitReachedError(existing.length);
  }
  const normalizedName = toLabelNameKey(name);
  const taken = existing.find((l) => l.normalizedName === normalizedName);
  if (taken) {
    throw new LabelNameTakenError({ id: taken.id, name: taken.name });
  }

  try {
    return await db.label.create({
      data: {
        organizationId,
        name,
        normalizedName,
        color: color ?? pickDefaultLabelColor(existing.map((l) => l.color)),
      },
      select: { id: true, name: true, color: true },
    });
  } catch (error) {
    // Another request created the same name between the read and the write:
    // the unique index kept one Label, which this one answers with.
    const winner = await findLabelTakingName(db, organizationId, name);
    if (winner) throw new LabelNameTakenError(winner);
    throw error;
  }
}

export type CreateLabelOutput = Awaited<ReturnType<typeof createLabel>>;
