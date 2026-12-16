import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import {
  LabelLimitReachedError,
  LabelNameTakenError,
  LabelsCoverageRequiredError,
} from "../_helpers/label-refusal";
import { createLabel } from "./create-label";

type FakeDb = NonNullable<Parameters<typeof createLabel>[1]>;

type StoredLabel = {
  id: string;
  name: string;
  normalizedName: string;
  color: string;
};

function stored(name: string, color = "red", id = `label_${name}`) {
  return { id, name, normalizedName: name.toLowerCase(), color };
}

function fakeDb(
  labels: StoredLabel[],
  {
    membership = { role: "member", user: { name: "Ada", email: "a@x.io" } },
    create = (args: { data: { name: string; color: string } }) =>
      Promise.resolve({ id: "label_new", ...args.data }),
    winner = null,
  }: {
    membership?: unknown;
    create?: (args: {
      data: { name: string; color: string };
    }) => Promise<unknown>;
    winner?: { id: string; name: string } | null;
  } = {},
) {
  const db = {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    label: {
      findMany: vi.fn().mockResolvedValue(labels),
      findFirst: vi.fn().mockResolvedValue(winner),
      create: vi.fn(create),
    },
  };
  return { db, fake: db as unknown as FakeDb };
}

const input = { organizationId: "org_1", userId: "user_1" };

describe("createLabel", () => {
  it("creates the Label for a plain member, name kept as typed", async () => {
    const { db, fake } = fakeDb([]);

    await createLabel({ ...input, name: "Bug", color: "blue" }, fake);

    expect(db.label.create).toHaveBeenCalledWith({
      data: {
        organizationId: "org_1",
        name: "Bug",
        normalizedName: "bug",
        color: "blue",
      },
      select: expect.anything(),
    });
  });

  it("refuses someone who is no Member of the Organization", async () => {
    const { db, fake } = fakeDb([], { membership: null });

    await expect(
      createLabel({ ...input, name: "Bug" }, fake),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.label.create).not.toHaveBeenCalled();
  });

  it("takes the colour the Organization uses least when none is given", async () => {
    const { db, fake } = fakeDb([
      stored("Bug", "red"),
      stored("Copy", "orange"),
    ]);

    await createLabel({ ...input, name: "Checkout" }, fake);

    expect(db.label.create.mock.calls[0]?.[0].data.color).toBe("yellow");
  });

  it("refuses a name another Label has in another case, naming that Label", async () => {
    const { db, fake } = fakeDb([stored("Bug")]);

    const refusal = await createLabel({ ...input, name: "BUG" }, fake).catch(
      (error: unknown) => error,
    );

    expect(refusal).toBeInstanceOf(LabelNameTakenError);
    expect((refusal as LabelNameTakenError).label).toEqual({
      id: "label_Bug",
      name: "Bug",
    });
    expect(db.label.create).not.toHaveBeenCalled();
  });

  it("refuses the hundred-and-first Label with the figures", async () => {
    const hundred = Array.from({ length: 100 }, (_, i) => stored(`L${i}`));
    const { db, fake } = fakeDb(hundred);

    const refusal = await createLabel(
      { ...input, name: "One more" },
      fake,
    ).catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(LabelLimitReachedError);
    expect(refusal).toMatchObject({
      reason: "limit_reached",
      resource: "labels",
      limit: 100,
      current: 100,
    });
    expect(db.label.create).not.toHaveBeenCalled();
  });

  it("creates the hundredth Label", async () => {
    const ninetyNine = Array.from({ length: 99 }, (_, i) => stored(`L${i}`));
    const { db, fake } = fakeDb(ninetyNine);

    await createLabel({ ...input, name: "Last one" }, fake);

    expect(db.label.create).toHaveBeenCalledOnce();
  });

  it("answers a concurrent creation of the same name with the Label that won", async () => {
    const { fake } = fakeDb([], {
      create: () => Promise.reject(new Error("Unique constraint failed")),
      winner: { id: "label_winner", name: "bug" },
    });

    const refusal = await createLabel({ ...input, name: "Bug" }, fake).catch(
      (error: unknown) => error,
    );

    expect(refusal).toBeInstanceOf(LabelNameTakenError);
    expect((refusal as LabelNameTakenError).label.id).toBe("label_winner");
  });

  it("lets any other write failure through", async () => {
    const failure = new Error("Connection lost");
    const { fake } = fakeDb([], { create: () => Promise.reject(failure) });

    await expect(createLabel({ ...input, name: "Bug" }, fake)).rejects.toBe(
      failure,
    );
  });

  describe("for an API token", () => {
    const covering = {
      apiToken: { organizationId: "org_1", coversEveryProject: true },
    };
    const restricted = {
      apiToken: { organizationId: "org_1", coversEveryProject: false },
    };

    it("creates the Label for a token covering every Project, no Membership read", async () => {
      const { db, fake } = fakeDb([]);

      await createLabel(
        { organizationId: "org_1", name: "Bug", ...covering },
        fake,
      );

      expect(db.member.findFirst).not.toHaveBeenCalled();
      expect(db.label.create).toHaveBeenCalledOnce();
    });

    it("refuses a token restricted to some Projects before reading anything", async () => {
      const { db, fake } = fakeDb([]);

      await expect(
        createLabel(
          { organizationId: "org_1", name: "Bug", ...restricted },
          fake,
        ),
      ).rejects.toBeInstanceOf(LabelsCoverageRequiredError);
      expect(db.label.findMany).not.toHaveBeenCalled();
      expect(db.label.create).not.toHaveBeenCalled();
    });
  });
});
