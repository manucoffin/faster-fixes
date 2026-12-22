import { describe, expect, it } from "vitest";

import { type ActivityActorColumns, toWebhookActor } from "./to-webhook-actor";

const NONE = {
  actorUserId: null,
  actorReviewerId: null,
  actorTokenId: null,
  actorTracker: null,
  actorClientName: null,
};

function columns(overrides: Partial<ActivityActorColumns>) {
  return {
    ...NONE,
    actorKind: "system",
    actorName: "Faster Fixes",
    ...overrides,
  };
}

describe("toWebhookActor", () => {
  it("names a Member by id and the name of that time", () => {
    expect(
      toWebhookActor(
        columns({
          actorKind: "user",
          actorUserId: "user_1",
          actorName: "Alex",
        }),
      ),
    ).toEqual({
      type: "user",
      user: { id: "user_1", name: "Alex" },
      client: null,
    });
  });

  it("names the MCP client a Member acted through", () => {
    expect(
      toWebhookActor(
        columns({
          actorKind: "user",
          actorUserId: "user_1",
          actorName: "Alex",
          actorClientName: "Claude Code",
        }),
      ),
    ).toEqual({
      type: "user",
      user: { id: "user_1", name: "Alex" },
      client: { name: "Claude Code" },
    });
  });

  it("names the Reviewer", () => {
    expect(
      toWebhookActor(
        columns({
          actorKind: "reviewer",
          actorReviewerId: "reviewer_1",
          actorName: "Dana",
        }),
      ),
    ).toEqual({
      type: "reviewer",
      reviewer: { id: "reviewer_1", name: "Dana" },
    });
  });

  it("names an API caller by its token", () => {
    expect(
      toWebhookActor(
        columns({
          actorKind: "api",
          actorTokenId: "token_1",
          actorName: "Release bot",
        }),
      ),
    ).toEqual({ type: "api", token: { id: "token_1", name: "Release bot" } });
  });

  it("keeps the name with a null id once the token is deleted", () => {
    expect(
      toWebhookActor(columns({ actorKind: "api", actorName: "Release bot" })),
    ).toEqual({ type: "api", token: { id: null, name: "Release bot" } });
  });

  it("names a Tracker", () => {
    expect(
      toWebhookActor(
        columns({
          actorKind: "tracker",
          actorTracker: "linear",
          actorName: "Linear",
        }),
      ),
    ).toEqual({ type: "tracker", tracker: "linear" });
  });

  it("names Faster Fixes itself", () => {
    expect(toWebhookActor(columns({}))).toEqual({ type: "system" });
  });

  it.each([
    columns({ actorKind: "tracker", actorTracker: "asana" }),
    columns({ actorKind: "robot" }),
  ])("returns null for an Actor it does not know", (unknown) => {
    expect(toWebhookActor(unknown)).toBeNull();
  });
});
