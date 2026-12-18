import { ApiError, STORAGE_KEY_TOKEN } from "@fasterfixes/core";
import { describe, expect, it, vi } from "vitest";

import {
  canSubmitComment,
  createReviewerIdentity,
  createReviewerSecret,
  isOpenFeedbackRefusal,
  isVisitorNameValid,
  normalizeVisitorName,
} from "./visitor-identity.js";

const SECRET = "a".repeat(48);

function fakeStorage() {
  const items = new Map<string, string>();
  return {
    items,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

// A server that creates a Reviewer once per secret, and records every
// request in the order it was sent.
function fakeServer() {
  const requests: string[] = [];
  const reviewers = new Map<string, string>();
  let failNextCreation: "refused" | "lost" | null = null;
  let failNextFeedback = false;
  return {
    requests,
    reviewers,
    failCreation(how: "refused" | "lost") {
      failNextCreation = how;
    },
    failFeedback() {
      failNextFeedback = true;
    },
    createReviewer: vi.fn(async (name: string, secret: string) => {
      requests.push(`reviewer:${name}`);
      if (failNextCreation === "refused") {
        failNextCreation = null;
        throw new ApiError(429, "Rate limit exceeded. Try again later.");
      }
      if (!reviewers.has(secret)) reviewers.set(secret, name);
      if (failNextCreation === "lost") {
        failNextCreation = null;
        throw new TypeError("Failed to fetch");
      }
      return { reviewer: { id: secret, name } };
    }),
    async createFeedback(comment: string, token: string) {
      requests.push(`feedback:${comment}`);
      if (failNextFeedback) {
        failNextFeedback = false;
        throw new ApiError(500, "Request failed");
      }
      return { comment, token };
    },
  };
}

// What the comment form's Submit does: the Reviewer first, then the Feedback.
function submitter(
  server: ReturnType<typeof fakeServer>,
  identity: ReturnType<typeof createReviewerIdentity>,
) {
  return async (comment: string) =>
    server.createFeedback(comment, await identity.ensure(identity.name));
}

describe("normalizeVisitorName", () => {
  it("trims the name and collapses its inner spaces, as the server does", () => {
    expect(normalizeVisitorName("  Marie   de  la Tour ")).toBe(
      "Marie de la Tour",
    );
  });
});

describe("isVisitorNameValid", () => {
  it.each([
    ["a blank name", "   ", false],
    ["one character", "M", true],
    ["50 characters", "m".repeat(50), true],
    ["51 characters", "m".repeat(51), false],
    [
      "50 characters once spaces collapse",
      ` ${"m".repeat(25)}   ${"m".repeat(24)} `,
      true,
    ],
  ])("judges %s", (_case, name, valid) => {
    expect(isVisitorNameValid(name)).toBe(valid);
  });
});

describe("createReviewerSecret", () => {
  it("makes 24 random bytes in hexadecimal, like any Reviewer token", () => {
    const secret = createReviewerSecret({
      getRandomValues: <T extends ArrayBufferView | null>(array: T) => {
        if (array instanceof Uint8Array) array.fill(0xab);
        return array;
      },
    });
    expect(secret).toBe("ab".repeat(24));
  });

  it("differs from one call to the next", () => {
    expect(createReviewerSecret()).toMatch(/^[0-9a-f]{48}$/);
    expect(createReviewerSecret()).not.toBe(createReviewerSecret());
  });
});

describe("canSubmitComment", () => {
  it.each([
    ["no comment", "", "Marie", true, false],
    [
      "a comment and no name, while the name is asked",
      "Broken",
      " ",
      true,
      false,
    ],
    [
      "a comment and a name, while the name is asked",
      "Broken",
      "Marie",
      true,
      true,
    ],
    ["a comment, with no name asked", "Broken", "", false, true],
    ["a comment and a name too long", "Broken", "m".repeat(51), true, false],
  ])(
    "enables Submit with %s: %s",
    (_case, comment, name, nameAsked, enabled) => {
      expect(canSubmitComment({ comment, name, nameAsked })).toBe(enabled);
    },
  );
});

describe("isOpenFeedbackRefusal", () => {
  it.each([
    ["a limit", new ApiError(429, "Rate limit exceeded"), true],
    ["an origin closed meanwhile", new ApiError(403, "Origin not open"), true],
    ["a bad name", new ApiError(422, "Enter a name"), false],
    ["a network failure", new TypeError("Failed to fetch"), false],
  ])("treats %s", (_case, error, neutral) => {
    expect(isOpenFeedbackRefusal(error)).toBe(neutral);
  });
});

describe("createReviewerIdentity", () => {
  it("asks no name and creates no Reviewer for a browser that already has a token", async () => {
    const server = fakeServer();
    const identity = createReviewerIdentity({
      token: "tok",
      client: server,
      storage: fakeStorage,
    });

    await expect(identity.ensure("")).resolves.toBe("tok");
    expect(server.createReviewer).not.toHaveBeenCalled();
  });

  it("creates the Reviewer, then sends the Feedback, on a visitor's first Submit", async () => {
    const server = fakeServer();
    const storage = fakeStorage();
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: () => storage,
      makeSecret: () => SECRET,
    });
    identity.name = "  Marie  ";

    await submitter(server, identity)("Broken button");

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "feedback:Broken button",
    ]);
    expect(identity.token).toBe(SECRET);
    expect(storage.items.get(STORAGE_KEY_TOKEN)).toBe(SECRET);
  });

  it("asks no name for the second Feedback of the page", async () => {
    const server = fakeServer();
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: fakeStorage,
      makeSecret: () => SECRET,
    });
    identity.name = "Marie";
    const submit = submitter(server, identity);

    await submit("First");
    await submit("Second");

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "feedback:First",
      "feedback:Second",
    ]);
  });

  it("does not store the secret before the server accepts it", async () => {
    const server = fakeServer();
    server.failCreation("refused");
    const storage = fakeStorage();
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: () => storage,
      makeSecret: () => SECRET,
    });

    await expect(identity.ensure("Marie")).rejects.toThrow(ApiError);

    expect(identity.token).toBeNull();
    expect(storage.items.size).toBe(0);
  });

  it("retries a failed Feedback from the Feedback, creating no second Reviewer", async () => {
    const server = fakeServer();
    server.failFeedback();
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: fakeStorage,
      makeSecret: () => SECRET,
    });
    identity.name = "Marie";
    const submit = submitter(server, identity);

    await expect(submit("Broken")).rejects.toThrow("Request failed");
    await submit("Broken");

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "feedback:Broken",
      "feedback:Broken",
    ]);
    expect(server.reviewers.size).toBe(1);
  });

  it("retries a lost answer to the creation with the same secret, giving one Reviewer", async () => {
    const server = fakeServer();
    server.failCreation("lost");
    const makeSecret = vi
      .fn()
      .mockReturnValueOnce(SECRET)
      .mockReturnValue("b".repeat(48));
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: fakeStorage,
      makeSecret,
    });
    identity.name = "Marie";
    const submit = submitter(server, identity);

    await expect(submit("Broken")).rejects.toThrow("Failed to fetch");
    await submit("Broken");

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "reviewer:Marie",
      "feedback:Broken",
    ]);
    expect([...server.reviewers.keys()]).toEqual([SECRET]);
    expect(identity.token).toBe(SECRET);
  });

  it("keeps the identity for the page when the browser refuses storage", async () => {
    const server = fakeServer();
    const identity = createReviewerIdentity({
      token: null,
      client: server,
      storage: () => ({
        setItem() {
          throw new DOMException("Blocked", "SecurityError");
        },
      }),
      makeSecret: () => SECRET,
    });

    await expect(identity.ensure("Marie")).resolves.toBe(SECRET);
    expect(identity.token).toBe(SECRET);
  });

  it("refuses to write when the injected client cannot create a Reviewer", async () => {
    const identity = createReviewerIdentity({
      token: null,
      client: {},
      storage: fakeStorage,
    });

    await expect(identity.ensure("Marie")).rejects.toThrow();
    expect(identity.token).toBeNull();
  });
});
