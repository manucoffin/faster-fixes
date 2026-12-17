import type { FeedbackClient, WidgetConfig } from "@fasterfixes/core";

import { resolveAttachmentsOffer } from "./attachment-offer.js";
import type { LoadAttachments } from "./attachments/contract.js";
import type { LoadConversation } from "./conversation/contract.js";
import { resolveConversationOffer } from "./conversation-offer.js";
import { createInertWidget } from "./instance.js";
import type { Widget } from "./instance.js";
import { mountWidget } from "./mount.js";
import {
  readBrowserCapabilities,
  resolveNarratedRecordingOffer,
  takesPartInNarratedRecording,
} from "./narrated-eligibility.js";
import { validateDisplayOptions } from "./options.js";
import type { DisplayOptions } from "./options.js";
import type { LoadRecorder } from "./recorder/contract.js";
import { resolveIdentity } from "./visibility.js";
import { createReviewerIdentity } from "./visitor-identity.js";

export type CreateWidgetOptions = DisplayOptions & {
  client: FeedbackClient;
  /**
   * `null` for a visitor of an Open origin, who has no identity yet: the
   * config must then say the origin is open, or nothing mounts.
   */
  reviewerToken: string | null;
  config: WidgetConfig;
  /**
   * Fetches the recorder file, once per page session. Without it there is no
   * Recording, automatic or narrated.
   */
  loadRecorder?: LoadRecorder;
  /**
   * Fetches the Attachments file the first time the paperclip is used.
   * Without it there is no paperclip.
   */
  loadAttachments?: LoadAttachments;
  /**
   * Fetches the conversation file the first time the panel opens. Without it
   * every Feedback opens the popover.
   */
  loadConversation?: LoadConversation;
};

/**
 * @unstable Internal API. No semver guarantees. May change or be removed in
 * any release.
 *
 * Runs the Widget against an injected `client`, with the Reviewer token, or
 * none, and the config already resolved. The public `init` resolves both,
 * then calls this.
 */
export function createWidget(input: CreateWidgetOptions): Widget {
  const { client, config, loadRecorder, loadAttachments, loadConversation } =
    input;
  const result = validateDisplayOptions(input);
  const identity = resolveIdentity(input.reviewerToken, config);
  if (!result.valid || typeof document === "undefined" || !identity) {
    return createInertWidget();
  }
  const { reviewerToken } = identity;
  // A visitor gains an identity at their first Submit, kept for the page.
  const reviewer = createReviewerIdentity({
    token: reviewerToken,
    client,
    storage: () => window.localStorage,
  });
  const part = {
    // A visitor has no identity to send a narrated Recording under yet.
    enabled: result.options.narratedRecording && reviewerToken !== null,
    client,
    browser: readBrowserCapabilities(window),
  };
  return mountWidget({
    options: result.options,
    client,
    reviewer,
    sharedReview: config.sharedReview === true,
    openOrigin: config.openOrigin === true,
    branding: config.branding,
    loadRecorder,
    narratedRecording: resolveNarratedRecordingOffer({ ...part, config }),
    narratedTakesPart: takesPartInNarratedRecording(part),
    attachments: resolveAttachmentsOffer({
      config,
      client,
      identity: reviewer,
      load: loadAttachments,
    }),
    loadConversation: resolveConversationOffer({
      config,
      client,
      load: loadConversation,
    }),
  });
}
