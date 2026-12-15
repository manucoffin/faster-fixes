import { ATTACHMENTS_PER_PARENT } from "@fasterfixes/core";
import type {
  AttachmentUpload,
  FeedbackAttachment,
  FeedbackClient,
  WidgetConfig,
} from "@fasterfixes/core";

import type { LoadAttachments } from "./attachments/contract.js";

/** What the comment form needs to offer Attachments. */
export type AttachmentsOffer = {
  load: LoadAttachments;
  upload: (upload: AttachmentUpload) => Promise<FeedbackAttachment>;
};

type OfferInput = {
  config: WidgetConfig;
  client: FeedbackClient;
  reviewerToken: string;
  /** Absent when the Widget runs without a way to reach the Attachments code. */
  load: LoadAttachments | undefined;
};

/**
 * Whether the paperclip is shown, and how files are uploaded. `null` leaves it
 * out: a server older than Attachments announces nothing, and a client
 * injected before them has no upload method.
 */
export function resolveAttachmentsOffer({
  config,
  client,
  reviewerToken,
  load,
}: OfferInput): AttachmentsOffer | null {
  const upload = client.uploadAttachment?.bind(client);
  if (config.attachmentsOffered !== true || !upload || !load) return null;
  return { load, upload: (file) => upload(file, reviewerToken) };
}

/** The paperclip's count, "2/5". */
export function formatAttachmentCount(count: number) {
  return `${count}/${ATTACHMENTS_PER_PARENT}`;
}
