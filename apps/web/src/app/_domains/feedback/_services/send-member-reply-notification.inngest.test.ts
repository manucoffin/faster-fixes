import { describe, expect, it, vi } from "vitest";

// The function's configuration as Inngest receives it.
vi.mock("@/server/inngest", () => ({
  inngest: {
    createFunction: (config: unknown, handler: unknown) => ({
      config,
      handler,
    }),
  },
}));

const { sendMemberReplyNotificationWhenWindowCloses } =
  (await import("./send-member-reply-notification.inngest")) as unknown as {
    sendMemberReplyNotificationWhenWindowCloses: {
      config: { triggers: { event: { name: string }; if?: string }[] };
    };
  };

describe("sendMemberReplyNotificationWhenWindowCloses", () => {
  // Every Comment is announced since `comment.created`: a Member's Comment
  // must neither start nor extend the window of this email.
  it("starts on a Comment announced by the Reviewer only", () => {
    const { triggers } = sendMemberReplyNotificationWhenWindowCloses.config;

    expect(triggers).toEqual([
      {
        event: expect.objectContaining({ name: "comment/created" }) as unknown,
        if: "event.data.authorKind == 'reviewer'",
      },
    ]);
  });
});
