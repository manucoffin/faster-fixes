import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import {
  LabelNameTakenError,
  LabelsCoverageRequiredError,
} from "../_helpers/label-refusal";
import { updateLabel } from "./update-label";

type FakeDb = NonNullable<Parameters<typeof updateLabel>[1]>;

function fakeDb({
  label = { organizationId: "org_1" } as { organizationId: string } | null,
  membership = { role: "member", user: { name: "Ada", email: "a@x.io" } } as
    | unknown
    | null,
  taken = null as { id: string; name: string } | null,
} = {}) {
  const db = {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    label: {
      findUnique: vi.fn().mockResolvedValue(label),
      findFirst: vi.fn().mockResolvedValue(taken),
      update: vi.fn().mockResolvedValue({ id: "label_1" }),
    },
  };
  return { db, fake: db as unknown as FakeDb };
}

const input = { labelId: "label_1", userId: "user_1" };

describe("updateLabel", () => {
  it("renames a Label for a plain member, with its normalized name", async () => {
    const { db, fake } = fakeDb();

    await updateLabel({ ...input, name: "Copy change" }, fake);

    expect(db.label.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "label_1" },
        data: { name: "Copy change", normalizedName: "copy change" },
      }),
    );
  });

  it("allows another case of the Label's own name", async () => {
    const { db, fake } = fakeDb();

    await updateLabel({ ...input, name: "BUG" }, fake);

    expect(db.label.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: "org_1",
          normalizedName: "bug",
          id: { not: "label_1" },
        },
      }),
    );
    expect(db.label.update).toHaveBeenCalledOnce();
  });

  it("refuses another Label's name, whatever the case", async () => {
    const { db, fake } = fakeDb({ taken: { id: "label_2", name: "Bug" } });

    await expect(
      updateLabel({ ...input, name: "bug" }, fake),
    ).rejects.toBeInstanceOf(LabelNameTakenError);
    expect(db.label.update).not.toHaveBeenCalled();
  });

  it("recolours without touching the name", async () => {
    const { db, fake } = fakeDb();

    await updateLabel({ ...input, color: "teal" }, fake);

    expect(db.label.findFirst).not.toHaveBeenCalled();
    expect(db.label.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { color: "teal" } }),
    );
  });

  it("answers a missing Label as not found", async () => {
    const { fake } = fakeDb({ label: null });

    await expect(
      updateLabel({ ...input, color: "teal" }, fake),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses someone who is no Member of the Label's Organization", async () => {
    const { db, fake } = fakeDb({ membership: null });

    await expect(
      updateLabel({ ...input, color: "teal" }, fake),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.label.update).not.toHaveBeenCalled();
  });

  describe("for an API token", () => {
    const covering = {
      apiToken: { organizationId: "org_1", coversEveryProject: true },
    };
    const restricted = {
      apiToken: { organizationId: "org_1", coversEveryProject: false },
    };

    it("recolours a Label of its Organization, no Membership read", async () => {
      const { db, fake } = fakeDb({ membership: null });

      await updateLabel(
        { labelId: "label_1", color: "teal", ...covering },
        fake,
      );

      expect(db.label.update).toHaveBeenCalledOnce();
    });

    it("refuses a restricted token before reading the Label", async () => {
      const { db, fake } = fakeDb();

      await expect(
        updateLabel({ labelId: "label_1", color: "teal", ...restricted }, fake),
      ).rejects.toBeInstanceOf(LabelsCoverageRequiredError);
      expect(db.label.findUnique).not.toHaveBeenCalled();
    });

    it("answers a Label of another Organization as not found", async () => {
      const { db, fake } = fakeDb({ label: { organizationId: "org_2" } });

      await expect(
        updateLabel({ labelId: "label_1", color: "teal", ...covering }, fake),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(db.label.update).not.toHaveBeenCalled();
    });
  });
});
