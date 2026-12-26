import { freeAttachmentFiles } from "@/server/storage/attachment-files";
import { deleteAssets } from "@/server/storage/delete-assets";
import { deleteStorageObject } from "@/server/storage/objects";

import type { ListOrganizationFilesOutput } from "./list-organization-files";

/**
 * Frees the files of a deleted Organization, as `listOrganizationFiles` read
 * them before the deletion. Storage is best effort: an object that cannot be
 * removed is logged and the Asset rows still go.
 */
export async function deleteOrganizationFiles({
  assetIds,
  attachmentFiles,
  logoKey,
}: ListOrganizationFilesOutput) {
  await deleteAssets(assetIds);
  await freeAttachmentFiles(attachmentFiles);

  if (logoKey === null) return;
  try {
    await deleteStorageObject({ key: logoKey });
  } catch (error) {
    console.error(`Failed to delete storage object (key=${logoKey}):`, error);
  }
}
