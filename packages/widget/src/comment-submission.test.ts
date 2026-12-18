import { ApiError } from "@fasterfixes/core";
import { describe, expect, it, vi } from "vitest";

import { uploadHeldFiles } from "./attachments/held-uploads.js";
import { submitComment } from "./comment-submission.js";
import { createReviewerIdentity } from "./visitor-identity.js";

type Held = { id: string | null; held: { name: string } | null };

// A server recording every request in the order it was sent, and refusing
// the files named in `refusedFiles`.
function fakeServer() {
  const requests: string[] = [];
  const refusedFiles = new Set<string>();
  const reviewers = new Set<string>();
  return {
    requests,
    refusedFiles,
    reviewers,
    createReviewer: vi.fn(async (name: string, secret: string) => {
      requests.push(`reviewer:${name}`);
      reviewers.add(secret);
      return { reviewer: { id: secret, name } };
    }),
    async uploadAttachment(name: string, token: string) {
      requests.push(`attachment:${name}`);
      if (!reviewers.has(token)) throw new ApiError(401, "Unknown token");
      if (refusedFiles.has(name)) throw new ApiError(500, "Upload failed");
      return `stored_${name}`;
    },
    async createFeedback(attachmentIds: string[], token: string) {
      requests.push(`feedback:${attachmentIds.join(",")}`);
      if (!reviewers.has(token)) throw new ApiError(401, "Unknown token");
      return { id: "feedback_1" };
    },
  };
}

// A visitor's form: the files held, and what Submit does with them.
function visitorForm(server: ReturnType<typeof fakeServer>, files: string[]) {
  const identity = createReviewerIdentity({
    token: null,
    client: server,
    storage: () => ({ setItem: () => {} }),
    makeSecret: () => "a".repeat(48),
  });
  identity.name = "Marie";
  let items: Held[] = files.map((name) => ({ id: null, held: { name } }));
  const submit = () =>
    submitComment({
      identity,
      uploadAttachments: async () => {
        const token = identity.token ?? "";
        try {
          return await uploadHeldFiles(items, (_item, file) =>
            server.uploadAttachment(file.name, token),
          );
        } catch (error) {
          // The form drops the file that failed, the first still held, as
          // the tray does.
          const failed = items.find((item) => item.held !== null);
          items = items.filter((item) => item !== failed);
          throw error;
        }
      },
      createFeedback: (token, attachmentIds) =>
        server.createFeedback(attachmentIds, token),
    });
  return { identity, submit };
}

describe("submitComment", () => {
  it("creates the Reviewer, then uploads the held files in order, then the Feedback", async () => {
    const server = fakeServer();
    const files = ["1.png", "2.png", "3.pdf", "4.txt", "5.mp4"];
    const { submit } = visitorForm(server, files);

    await submit();

    expect(server.requests).toEqual([
      "reviewer:Marie",
      ...files.map((name) => `attachment:${name}`),
      `feedback:${files.map((name) => `stored_${name}`).join(",")}`,
    ]);
  });

  it("creates no Feedback when a file fails, and a retry sends neither the Reviewer nor the uploaded files again", async () => {
    const server = fakeServer();
    server.refusedFiles.add("2.png");
    const { submit } = visitorForm(server, ["1.png", "2.png", "3.pdf"]);

    await expect(submit()).rejects.toThrow();
    expect(server.requests).toEqual([
      "reviewer:Marie",
      "attachment:1.png",
      "attachment:2.png",
    ]);

    server.requests.length = 0;
    await submit();

    expect(server.createReviewer).toHaveBeenCalledOnce();
    expect(server.requests).toEqual([
      "attachment:3.pdf",
      "feedback:stored_1.png,stored_3.pdf",
    ]);
  });

  it("uploads nothing while the Reviewer cannot be created", async () => {
    const server = fakeServer();
    server.createReviewer.mockRejectedValueOnce(
      new ApiError(429, "Rate limit exceeded. Try again later."),
    );
    const { submit } = visitorForm(server, ["1.png"]);

    await expect(submit()).rejects.toThrow();
    expect(server.requests).toEqual([]);

    await submit();
    expect(server.requests).toEqual([
      "reviewer:Marie",
      "attachment:1.png",
      "feedback:stored_1.png",
    ]);
  });

  it("sends an invited Reviewer's Feedback under their token with no creation", async () => {
    const server = fakeServer();
    server.reviewers.add("invited_token");
    const identity = createReviewerIdentity({
      token: "invited_token",
      client: server,
      storage: () => ({ setItem: () => {} }),
    });

    await submitComment({
      identity,
      uploadAttachments: async () => ["stored_early"],
      createFeedback: (token, ids) => server.createFeedback(ids, token),
    });

    expect(server.requests).toEqual(["feedback:stored_early"]);
  });
});
