import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { listLabels } from "./list-labels";

type FakeDb = NonNullable<Parameters<typeof listLabels>[1]>;

function fakeDb(membership: unknown) {
  const db = {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    label: {
      findMany: vi.fn().mockResolvedValue([
        { id: "label_1", name: "Bug", color: "red", _count: { feedbacks: 3 } },
        {
          id: "label_2",
          name: "copy",
          color: "teal",
          _count: { feedbacks: 0 },
        },
      ]),
    },
  };
  return { db, fake: db as unknown as FakeDb };
}

const input = { organizationId: "org_1", userId: "user_1" };

describe("listLabels", () => {
  it("gives each Label with the number of Feedback that carry it", async () => {
    const { fake } = fakeDb({ role: "member", user: { name: "A", email: "" } });

    await expect(listLabels(input, fake)).resolves.toEqual([
      { id: "label_1", name: "Bug", color: "red", feedbackCount: 3 },
      { id: "label_2", name: "copy", color: "teal", feedbackCount: 0 },
    ]);
  });

  it("refuses someone who is no Member of the Organization", async () => {
    const { db, fake } = fakeDb(null);

    await expect(listLabels(input, fake)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.label.findMany).not.toHaveBeenCalled();
  });
});
