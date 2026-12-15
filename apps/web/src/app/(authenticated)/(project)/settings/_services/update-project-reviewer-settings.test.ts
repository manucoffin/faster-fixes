import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { updateProjectReviewerSettings } from "./update-project-reviewer-settings";

type FakeDb = NonNullable<Parameters<typeof updateProjectReviewerSettings>[1]>;

function fakeDb(
  project: { organizationId: string } | null,
  membership: { id: string } | null,
) {
  const db = {
    project: {
      findUnique: vi.fn().mockResolvedValue(project),
      update: vi.fn(
        async ({
          data,
        }: {
          data: {
            sharedReview?: boolean;
            notifyReviewerOnReply?: boolean;
            notifyReviewerOnResolved?: boolean;
          };
        }) => ({
          sharedReview: data.sharedReview ?? true,
          notifyReviewerOnReply: data.notifyReviewerOnReply ?? true,
          notifyReviewerOnResolved: data.notifyReviewerOnResolved ?? false,
        }),
      ),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  };
  return db as unknown as FakeDb & {
    project: { update: ReturnType<typeof vi.fn> };
    member: { findFirst: ReturnType<typeof vi.fn> };
  };
}

const input = {
  projectId: "project_1",
  userId: "user_1",
  notifyReviewerOnReply: false,
};

describe("updateProjectReviewerSettings", () => {
  it("turns Reply emails off for an owner or admin", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });

    await expect(updateProjectReviewerSettings(input, db)).resolves.toEqual({
      sharedReview: true,
      notifyReviewerOnReply: false,
      notifyReviewerOnResolved: false,
    });
    expect(db.member.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org_1",
        userId: "user_1",
        role: { in: ["owner", "admin"] },
      },
      select: { id: true },
    });
    expect(db.project.update).toHaveBeenCalledWith({
      where: { id: "project_1" },
      data: {
        sharedReview: undefined,
        notifyReviewerOnReply: false,
        notifyReviewerOnResolved: undefined,
      },
      select: {
        sharedReview: true,
        notifyReviewerOnReply: true,
        notifyReviewerOnResolved: true,
      },
    });
  });

  it("turns Shared review off and leaves Reply emails as they are", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });

    await expect(
      updateProjectReviewerSettings(
        { projectId: "project_1", userId: "user_1", sharedReview: false },
        db,
      ),
    ).resolves.toEqual({
      sharedReview: false,
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
    });
    expect(db.project.update).toHaveBeenCalledWith({
      where: { id: "project_1" },
      data: {
        sharedReview: false,
        notifyReviewerOnReply: undefined,
        notifyReviewerOnResolved: undefined,
      },
      select: {
        sharedReview: true,
        notifyReviewerOnReply: true,
        notifyReviewerOnResolved: true,
      },
    });
  });

  it("turns resolution emails on and leaves the other settings as they are", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });

    await expect(
      updateProjectReviewerSettings(
        {
          projectId: "project_1",
          userId: "user_1",
          notifyReviewerOnResolved: true,
        },
        db,
      ),
    ).resolves.toEqual({
      sharedReview: true,
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: true,
    });
  });

  it.each([
    ["Reply emails", input],
    [
      "resolution emails",
      {
        ...input,
        notifyReviewerOnReply: undefined,
        notifyReviewerOnResolved: true,
      },
    ],
    [
      "Shared review",
      { ...input, notifyReviewerOnReply: undefined, sharedReview: true },
    ],
  ])(
    "refuses %s to a Member who is neither owner nor admin and changes nothing",
    async (_setting, request) => {
      const db = fakeDb({ organizationId: "org_1" }, null);

      await expect(updateProjectReviewerSettings(request, db)).rejects.toThrow(
        new ForbiddenError(
          "Only owners and admins can change the Reviewer settings.",
        ),
      );
      expect(db.project.update).not.toHaveBeenCalled();
    },
  );

  it("reports an unknown Project as not found", async () => {
    const db = fakeDb(null, { id: "member_1" });

    await expect(updateProjectReviewerSettings(input, db)).rejects.toThrow(
      new NotFoundError("Project not found."),
    );
  });
});
