/** Two Attachments with their files, as a delete reads them to free storage. */
export const attachmentFiles = ["attachment_1", "attachment_2"].map((id) => ({
  id,
  organizationId: "org_1",
  assetId: `asset_${id}`,
}));
