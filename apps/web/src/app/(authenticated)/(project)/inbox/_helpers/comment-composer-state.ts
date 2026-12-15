// When the inbox composer may post: a text or at least one `ready`
// Attachment, and no file still uploading, so a Comment never leaves without
// a file its writer saw in it.

export type ComposerAttachment = {
  state: "uploading" | "ready";
  attachmentId: string | null;
};

export function canSubmitComment({
  body,
  attachments,
}: {
  body: string;
  attachments: ComposerAttachment[];
}) {
  if (attachments.some(({ state }) => state === "uploading")) return false;
  return body.trim().length > 0 || attachments.length > 0;
}

/** The ids the Comment is created with: the chips still shown, all uploaded. */
export function getComposerAttachmentIds(attachments: ComposerAttachment[]) {
  return attachments.flatMap(({ state, attachmentId }) =>
    state === "ready" && attachmentId ? [attachmentId] : [],
  );
}
