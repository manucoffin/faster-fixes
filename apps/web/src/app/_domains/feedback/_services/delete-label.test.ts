import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { LabelsCoverageRequiredError } from "../_helpers/label-refusal";
import { deleteLabel } from "./delete-label";

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

type FakeDb = NonNullable<Parameters<typeof deleteLabel>[1]>;

function fakeDb({
  label = { organizationId: "org_1" } as { organizationId: string } | null,
  role = "owner" as string | null,
  deleted = 1,
} = {}) {
  const db = {
    member: {
      findFirst: vi
        .fn()
        .mockResolvedValue(
          role && { role, user: { name: "Ada", email: "a@x.io" } },
        ),
    },
    label: {
      findUnique: vi.fn().mockResolvedValue(label),
      deleteMany: vi.fn().mockResolvedValue({ count: deleted }),
    },
    feedback: { update: vi.fn() },
    activityEntry: { create: vi.fn() },
  };
  return { db, fake: db as unknown as FakeDb };
}

const input = { labelId: "label_1", userId: "user_1" };

describe("deleteLabel", () => {
  it.each(["owner", "admin"])("deletes the Label for an %s", async (role) => {
    const { db, fake } = fakeDb({ role });

    await expect(deleteLabel(input, fake)).resolves.toEqual({ id: "label_1" });
    expect(db.label.deleteMany).toHaveBeenCalledWith({
      where: { id: "label_1" },
    });
  });

  it("writes no Activity entry and leaves every Feedback alone", async () => {
    const { db, fake } = fakeDb();

    await deleteLabel(input, fake);

    expect(db.activityEntry.create).not.toHaveBeenCalled();
    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  // Deleting a Label used by hundreds of Feedback must not burst `feedback.updated`.
  it("announces no Feedback update, so no Webhook event is published", async () => {
    const { fake } = fakeDb({ deleted: 1 });

    await deleteLabel(input, fake);

    expect(inngestSend).not.toHaveBeenCalled();
  });

  it("refuses a plain member", async () => {
    const { db, fake } = fakeDb({ role: "member" });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.label.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses someone who is no Member of the Label's Organization", async () => {
    const { db, fake } = fakeDb({ role: null });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.label.deleteMany).not.toHaveBeenCalled();
  });

  it("answers a missing Label as not found", async () => {
    const { fake } = fakeDb({ label: null });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("answers a Label deleted meanwhile as not found", async () => {
    const { fake } = fakeDb({ deleted: 0 });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  describe("for an API token", () => {
    const covering = {
      apiToken: { organizationId: "org_1", coversEveryProject: true },
    };
    const restricted = {
      apiToken: { organizationId: "org_1", coversEveryProject: false },
    };

    it("deletes the Label for a token covering every Project, which has no Role", async () => {
      const { db, fake } = fakeDb({ role: null });

      await expect(
        deleteLabel({ labelId: "label_1", ...covering }, fake),
      ).resolves.toEqual({ id: "label_1" });
      expect(db.label.deleteMany).toHaveBeenCalledOnce();
    });

    it("refuses a restricted token", async () => {
      const { db, fake } = fakeDb();

      await expect(
        deleteLabel({ labelId: "label_1", ...restricted }, fake),
      ).rejects.toBeInstanceOf(LabelsCoverageRequiredError);
      expect(db.label.deleteMany).not.toHaveBeenCalled();
    });

    it("answers a Label of another Organization as not found", async () => {
      const { db, fake } = fakeDb({ label: { organizationId: "org_2" } });

      await expect(
        deleteLabel({ labelId: "label_1", ...covering }, fake),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(db.label.deleteMany).not.toHaveBeenCalled();
    });
  });
});
