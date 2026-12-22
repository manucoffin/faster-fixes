import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { getProjectReviewerSettings } from "./get-project-reviewer-settings";

type FakeDb = NonNullable<Parameters<typeof getProjectReviewerSettings>[1]>;

function fakeDb(
  project: {
    organizationId: string;
    sharedReview: boolean;
    openOrigins: string[];
    notifyReviewerOnReply: boolean;
    notifyReviewerOnResolved: boolean;
  } | null,
  membership: { role: string } | null,
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  } as unknown as FakeDb;
}

const input = { projectId: "project_1", userId: "user_1" };
const project = {
  organizationId: "org_1",
  sharedReview: false,
  openOrigins: [],
  notifyReviewerOnReply: true,
  notifyReviewerOnResolved: false,
};

describe("getProjectReviewerSettings", () => {
  it("reports an unknown Project as not found", async () => {
    await expect(
      getProjectReviewerSettings(input, fakeDb(null, { role: "owner" })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a User who is not a Member of the Project's Organization", async () => {
    await expect(
      getProjectReviewerSettings(input, fakeDb(project, null)),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it.each([
    ["owner", true],
    ["admin", true],
    ["member", false],
  ])(
    "shows Shared review and both email switches to a %s, who may change them: %s",
    async (role, canUpdate) => {
      await expect(
        getProjectReviewerSettings(input, fakeDb(project, { role })),
      ).resolves.toEqual({
        sharedReview: false,
        hasOpenOrigins: false,
        notifyReviewerOnReply: true,
        notifyReviewerOnResolved: false,
        canUpdate,
      });
    },
  );

  it("tells whether an Open origin is listed, so turning Shared review on warns", async () => {
    await expect(
      getProjectReviewerSettings(
        input,
        fakeDb(
          { ...project, openOrigins: ["staging.acme.com"] },
          {
            role: "owner",
          },
        ),
      ),
    ).resolves.toMatchObject({ hasOpenOrigins: true });
  });
});
