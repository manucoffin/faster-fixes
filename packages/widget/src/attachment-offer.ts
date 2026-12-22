import { ATTACHMENTS_PER_PARENT } from "@fasterfixes/core";
import type {
  AttachmentUpload,
  FeedbackAttachment,
  FeedbackClient,
  WidgetConfig,
} from "@fasterfixes/core";

import type { LoadAttachments } from "./attachments/contract.js";
import type { ReviewerIdentity } from "./visitor-identity.js";

/** What the comment form needs to offer Attachments. */
export type AttachmentsOffer = {
  load: LoadAttachments;
  /** Sends one file under the browser's identity, which must exist by then. */
  upload: (upload: AttachmentUpload) => Promise<FeedbackAttachment>;
  /**
   * Whether a pick is held in the form until Submit: a visitor's files have
   * no Reviewer to belong to until their first Feedback creates one.
   */
  holds: () => boolean;
};

type OfferInput = {
  config: WidgetConfig;
  client: FeedbackClient;
  identity: Pick<ReviewerIdentity, "token">;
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
  identity,
  load,
}: OfferInput): AttachmentsOffer | null {
  const upload = client.uploadAttachment?.bind(client);
  if (config.attachmentsOffered !== true || !upload || !load) return null;
  return {
    load,
    upload(file) {
      const { token } = identity;
      if (!token) return Promise.reject(new Error("No reviewer identity yet"));
      return upload(file, token);
    },
    holds: () => identity.token === null,
  };
}

/** The paperclip's count, "2/5". */
export function formatAttachmentCount(count: number) {
  return `${count}/${ATTACHMENTS_PER_PARENT}`;
}
