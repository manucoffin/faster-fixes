import type {
  AttachmentUpload,
  FeedbackAttachment,
  FeedbackClient,
} from "@fasterfixes/core";
import { describe, expect, it, vi } from "vitest";

import {
  formatAttachmentCount,
  resolveAttachmentsOffer,
} from "./attachment-offer.js";

const stored: FeedbackAttachment = {
  id: "attachment_1",
  filename: "brief.pdf",
  contentType: "application/pdf",
  size: 4,
  url: "https://files.test/brief.pdf",
};

function createClient(withUpload: boolean) {
  const uploadAttachment = vi.fn((_upload: AttachmentUpload, _token: string) =>
    Promise.resolve(stored),
  );
  const client = {
    getConfig: vi.fn(),
    getFeedback: vi.fn(),
    createFeedback: vi.fn(),
    updateFeedback: vi.fn(),
    deleteFeedback: vi.fn(),
    attachScreenshot: vi.fn(),
    ...(withUpload && { uploadAttachment }),
  } satisfies FeedbackClient;
  return { client, uploadAttachment };
}

const load = () => Promise.resolve(null);
const config = { enabled: true, branding: false };

describe("resolveAttachmentsOffer", () => {
  it("offers Attachments when the server announces them and the client can upload", async () => {
    const { client, uploadAttachment } = createClient(true);
    const offer = resolveAttachmentsOffer({
      config: { ...config, attachmentsOffered: true },
      client,
      identity: { token: "reviewer_token" },
      load,
    });

    const upload = {
      file: new Blob(["%PDF"]),
      filename: "brief.pdf",
      contentType: "application/pdf",
    };
    await expect(offer?.upload(upload)).resolves.toEqual(stored);
    expect(uploadAttachment).toHaveBeenCalledWith(upload, "reviewer_token");
  });

  it("holds a visitor's files until their identity exists, then uploads under it", async () => {
    const { client, uploadAttachment } = createClient(true);
    const identity: { token: string | null } = { token: null };
    const offer = resolveAttachmentsOffer({
      config: { ...config, attachmentsOffered: true },
      client,
      identity,
      load,
    });
    const upload = {
      file: new Blob(["%PDF"]),
      filename: "brief.pdf",
      contentType: "application/pdf",
    };

    expect(offer?.holds()).toBe(true);
    await expect(offer?.upload(upload)).rejects.toThrow();
    expect(uploadAttachment).not.toHaveBeenCalled();

    identity.token = "visitor_secret";
    expect(offer?.holds()).toBe(false);
    await offer?.upload(upload);
    expect(uploadAttachment).toHaveBeenCalledWith(upload, "visitor_secret");
  });

  it("shows no paperclip against a server that does not announce them", () => {
    const { client } = createClient(true);

    expect(
      resolveAttachmentsOffer({
        config,
        client,
        identity: { token: "reviewer_token" },
        load,
      }),
    ).toBeNull();
    expect(
      resolveAttachmentsOffer({
        config: { ...config, attachmentsOffered: false },
        client,
        identity: { token: "reviewer_token" },
        load,
      }),
    ).toBeNull();
  });

  it("shows no paperclip for a client that cannot upload", () => {
    const { client } = createClient(false);

    expect(
      resolveAttachmentsOffer({
        config: { ...config, attachmentsOffered: true },
        client,
        identity: { token: "reviewer_token" },
        load,
      }),
    ).toBeNull();
  });

  it("shows no paperclip without a way to load the Attachments code", () => {
    const { client } = createClient(true);

    expect(
      resolveAttachmentsOffer({
        config: { ...config, attachmentsOffered: true },
        client,
        identity: { token: "reviewer_token" },
        load: undefined,
      }),
    ).toBeNull();
  });
});

describe("formatAttachmentCount", () => {
  it.each([
    [0, "0/5"],
    [2, "2/5"],
    [5, "5/5"],
  ])("shows %i Attachments as %s", (count, text) => {
    expect(formatAttachmentCount(count)).toBe(text);
  });
});
