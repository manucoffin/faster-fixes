import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { fakeInboxDb, member, pageRow, project } from "./_inbox-test-doubles";
import { listFeedbackMarkdown } from "./list-feedback-markdown";

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn().mockResolvedValue("https://signed.example/x"),
}));

type FakeDb = NonNullable<Parameters<typeof listFeedbackMarkdown>[1]>;

const fakeDb = fakeInboxDb<FakeDb>;

const input = {
  projectId: "project_1",
  feedbackIds: ["a", "b"],
  userId: "user_1",
};

describe("listFeedbackMarkdown", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      listFeedbackMarkdown(input, fakeDb(null, member)),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      listFeedbackMarkdown(input, fakeDb(project, null)),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("writes the selected Feedback of the project alone, in one document", async () => {
    const db = fakeDb(project, member, [
      { ...pageRow, id: "a", description: "Checkout is slow" },
      { ...pageRow, id: "b", description: "Logo is blurry" },
    ]);
    const markdown = await listFeedbackMarkdown(input, db);

    expect(vi.mocked(db.feedback.findMany).mock.calls[0]?.[0]?.where).toEqual({
      id: { in: ["a", "b"] },
      projectId: "project_1",
    });
    expect(markdown.split("\n\n---\n\n")).toHaveLength(2);
    expect(markdown).toContain("Checkout is slow");
    expect(markdown).toContain("Logo is blurry");
  });
});
