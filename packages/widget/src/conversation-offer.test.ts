import type { FeedbackClient } from "@fasterfixes/core";
import { describe, expect, it, vi } from "vitest";

import { resolveConversationOffer } from "./conversation-offer.js";

function createClient(withReplies: { get: boolean; create: boolean }) {
  return {
    getConfig: vi.fn(),
    getFeedback: vi.fn(),
    createFeedback: vi.fn(),
    updateFeedback: vi.fn(),
    deleteFeedback: vi.fn(),
    attachScreenshot: vi.fn(),
    ...(withReplies.get && { getReplies: vi.fn() }),
    ...(withReplies.create && { createReply: vi.fn() }),
  } satisfies FeedbackClient;
}

const load = () => Promise.resolve(null);
const config = { enabled: true, branding: false };
const client = createClient({ get: true, create: true });

describe("resolveConversationOffer", () => {
  it("offers the panel when the server announces it, the client has both Reply methods and the file can load", () => {
    expect(
      resolveConversationOffer({
        config: { ...config, conversationOffered: true },
        client,
        load,
      }),
    ).toBe(load);
  });

  it("offers nothing against a server that does not announce the conversation", () => {
    expect(resolveConversationOffer({ config, client, load })).toBeNull();
    expect(
      resolveConversationOffer({
        config: { ...config, conversationOffered: false },
        client,
        load,
      }),
    ).toBeNull();
  });

  it.each([
    { get: false, create: true },
    { get: true, create: false },
    { get: false, create: false },
  ])(
    "offers nothing to a client without both Reply methods (%o)",
    (methods) => {
      expect(
        resolveConversationOffer({
          config: { ...config, conversationOffered: true },
          client: createClient(methods),
          load,
        }),
      ).toBeNull();
    },
  );

  it("offers nothing without a way to load the conversation file", () => {
    expect(
      resolveConversationOffer({
        config: { ...config, conversationOffered: true },
        client,
        load: undefined,
      }),
    ).toBeNull();
  });
});
