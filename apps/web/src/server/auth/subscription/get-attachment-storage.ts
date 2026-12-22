import { isCloud } from "@/utils/environment/env";
import type { Prisma } from "@workspace/db/types";
import { resolveOrganizationPlan } from "./resolve-organization-plan";

export type AttachmentStorage = {
  /** The Plan's limit in bytes, `null` off the cloud, where there is none. */
  limit: number | null;
  /** The sizes of the Organization's `ready` Attachments, attached or not. */
  used: number;
  /** The declared sizes of the uploads still `uploading`. */
  reserved: number;
};

/**
 * The Organization's Attachment storage: its Plan's limit, what its `ready`
 * Attachments use, and what the uploads in progress have reserved. `used` is
 * the published figure; the check adds `reserved` to it.
 */
export async function getAttachmentStorage(
  organizationId: string,
  prisma: Prisma.TransactionClient,
): Promise<AttachmentStorage> {
  const [limit, sums] = await Promise.all([
    isCloud()
      ? resolveOrganizationPlan(organizationId, prisma).then(
          ({ limits }) => limits.attachmentStorage,
        )
      : null,
    prisma.attachment.groupBy({
      by: ["state"],
      where: { organizationId },
      _sum: { size: true },
    }),
  ]);
  const sumOf = (state: string) =>
    sums.find((row) => row.state === state)?._sum.size ?? 0;

  return { limit, used: sumOf("ready"), reserved: sumOf("uploading") };
}
