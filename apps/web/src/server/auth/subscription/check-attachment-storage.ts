import { isCloud } from "@/utils/environment/env";
import type { Prisma } from "@workspace/db/types";
import { getAttachmentStorage } from "./get-attachment-storage";

export type AttachmentStorageCheck =
  | { allowed: true }
  | {
      allowed: false;
      /** The Plan's limit in bytes. */
      limit: number;
      /** The bytes already taken: the `ready` Attachments and the uploads in progress. */
      current: number;
    };

/**
 * May this Organization store `declaredSize` more bytes of Attachments. Every
 * upload path asks it before reserving its row, with the transaction client
 * that reserves it: the Organization's row is locked for the rest of that
 * transaction, so two uploads in progress cannot pass the limit together.
 * Always yes off the cloud.
 */
export async function checkAttachmentStorage(
  organizationId: string,
  declaredSize: number,
  tx: Prisma.TransactionClient,
): Promise<AttachmentStorageCheck> {
  if (!isCloud()) return { allowed: true };

  // Serialises the uploads of one Organization: the next one reads the sums
  // only once the row this one reserves is committed.
  await tx.$queryRaw`SELECT 1 FROM "organization" WHERE "id" = ${organizationId} FOR UPDATE`;

  const { limit, used, reserved } = await getAttachmentStorage(
    organizationId,
    tx,
  );
  const current = used + reserved;
  if (limit === null || current + declaredSize <= limit) {
    return { allowed: true };
  }
  return { allowed: false, limit, current };
}
