import { ApiError } from "@fasterfixes/core";
import type {
  CreateFeedbackResponse,
  NarratedRecordingUploadResult,
} from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import {
  isOpenNarratedRefusal,
  sendNarratedAsReviewer,
} from "./narrated-submission.js";
import { createReviewerIdentity } from "./visitor-identity.js";

const SECRET = "b".repeat(48);
const INVITED = "c".repeat(48);

// A server keyed like the real one: a known secret answers its Reviewer, a
// known Recording identifier answers its Feedback.
function fakeServer() {
  const requests: string[] = [];
  const reviewers = new Map<string, string>();
  const feedback = new Map<string, string>();
  let refuseReviewer: number | null = null;
  let refuseRecording: number | null = null;
  return {
    requests,
    reviewers,
    feedback,
    refuseReviewerWith(status: number | null) {
      refuseReviewer = status;
    },
    refuseRecordingWith(status: number | null) {
      refuseRecording = status;
    },
    async createReviewer(name: string, secret: string) {
      requests.push(`reviewer:${name}`);
      if (refuseReviewer !== null) throw new ApiError(refuseReviewer, "No");
      if (!reviewers.has(secret)) reviewers.set(secret, name);
      return { reviewer: { id: secret, name: reviewers.get(secret) ?? name } };
    },
    async sendRecording(
      recordingId: string,
      token: string,
    ): Promise<NarratedRecordingUploadResult> {
      requests.push(`recording:${recordingId}`);
      if (refuseRecording !== null) {
        return { outcome: "failed", status: refuseRecording };
      }
      const owner =
        reviewers.get(token) ?? (token === INVITED ? "Invited" : null);
      if (!owner) return { outcome: "failed", status: 403 };
      if (!feedback.has(recordingId)) feedback.set(recordingId, owner);
      return {
        outcome: "sent",
        feedback: { id: recordingId } as CreateFeedbackResponse,
      };
    },
  };
}

function identityFor(
  server: ReturnType<typeof fakeServer>,
  token: string | null,
) {
  return createReviewerIdentity({
    token,
    client: server,
    storage: () => ({ setItem: () => {} }),
    makeSecret: () => SECRET,
  });
}

describe("sendNarratedAsReviewer", () => {
  it("creates the Reviewer under the name given, then sends the Recording as them", async () => {
    const server = fakeServer();
    const identity = identityFor(server, null);
    identity.name = "  Marie   Curie ";

    const result = await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });

    expect(result.outcome).toBe("sent");
    expect(server.requests).toEqual([
      "reviewer:Marie Curie",
      "recording:rec_1",
    ]);
    expect(server.feedback.get("rec_1")).toBe("Marie Curie");
    expect(identity.token).toBe(SECRET);
  });

  it("asks no name of the next Feedback once the first was sent", async () => {
    const server = fakeServer();
    const identity = identityFor(server, null);
    identity.name = "Marie";
    await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });

    await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_2", token),
    });

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "recording:rec_1",
      "recording:rec_2",
    ]);
  });

  it("sends an invited Reviewer's Recording under their token, asking no name", async () => {
    const server = fakeServer();
    const identity = identityFor(server, INVITED);

    const result = await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });

    expect(result.outcome).toBe("sent");
    expect(server.requests).toEqual(["recording:rec_1"]);
  });

  it("keeps the take when the Reviewer creation is refused, with its status", async () => {
    const server = fakeServer();
    server.refuseReviewerWith(429);
    const identity = identityFor(server, null);
    identity.name = "Marie";

    const result = await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });

    expect(result).toEqual({ outcome: "failed", status: 429 });
    expect(server.requests).toEqual(["reviewer:Marie"]);
    expect(identity.token).toBeNull();
    expect(identity.name).toBe("Marie");
  });

  it("creates no second Reviewer and no second Feedback on a retry after a failed send", async () => {
    const server = fakeServer();
    const identity = identityFor(server, null);
    identity.name = "Marie";
    server.refuseRecordingWith(0);
    const send = () =>
      sendNarratedAsReviewer({
        identity,
        send: (token) => server.sendRecording("rec_1", token),
      });

    expect((await send()).outcome).toBe("failed");
    server.refuseRecordingWith(null);
    expect((await send()).outcome).toBe("sent");
    // The answer was lost: the same Recording is sent again.
    expect((await send()).outcome).toBe("sent");

    expect(server.requests).toEqual([
      "reviewer:Marie",
      "recording:rec_1",
      "recording:rec_1",
      "recording:rec_1",
    ]);
    expect(server.reviewers.size).toBe(1);
    expect(server.feedback.size).toBe(1);
  });

  it("sends the same secret again when the Reviewer's creation answer was lost", async () => {
    const server = fakeServer();
    const identity = identityFor(server, null);
    identity.name = "Marie";
    server.refuseReviewerWith(0);
    await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });
    server.refuseReviewerWith(null);

    const result = await sendNarratedAsReviewer({
      identity,
      send: (token) => server.sendRecording("rec_1", token),
    });

    expect(result.outcome).toBe("sent");
    expect(server.reviewers.size).toBe(1);
  });
});

describe("isOpenNarratedRefusal", () => {
  it("names a limit and a closed origin, and nothing else", () => {
    expect(isOpenNarratedRefusal({ outcome: "failed", status: 429 })).toBe(
      true,
    );
    expect(isOpenNarratedRefusal({ outcome: "failed", status: 403 })).toBe(
      true,
    );
    expect(isOpenNarratedRefusal({ outcome: "failed", status: 0 })).toBe(false);
    expect(isOpenNarratedRefusal({ outcome: "failed", status: 500 })).toBe(
      false,
    );
    expect(isOpenNarratedRefusal({ outcome: "plan-refused" })).toBe(false);
  });
});
