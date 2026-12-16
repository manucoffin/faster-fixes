import { describe, expect, it, vi } from "vitest";
import { upsertImportReviewer } from "./upsert-import-reviewer";

type FakeDb = NonNullable<Parameters<typeof upsertImportReviewer>[2]>;

type FakeReviewer = {
  id: string;
  projectId: string;
  name: string;
  createdVia: string;
  isActive: boolean;
};

// A small in-memory world applying the queries of the service.
function fakeDb(reviewers: FakeReviewer[]) {
  return {
    reviewer: {
      findFirst: vi.fn(({ where }: { where: Partial<FakeReviewer> }) =>
        Promise.resolve(
          reviewers.find((r) =>
            Object.entries(where).every(
              ([field, value]) => r[field as keyof FakeReviewer] === value,
            ),
          ) ?? null,
        ),
      ),
      update: vi.fn(
        ({ where, data }: { where: { id: string }; data: object }) => {
          const reviewer = reviewers.find((r) => r.id === where.id)!;
          Object.assign(reviewer, data);
          return Promise.resolve(reviewer);
        },
      ),
      create: vi.fn(
        ({ data }: { data: Omit<FakeReviewer, "id"> & { token: string } }) => {
          const reviewer = {
            id: `reviewer_${reviewers.length + 1}`,
            projectId: data.projectId,
            name: data.name,
            createdVia: data.createdVia,
            isActive: data.isActive,
          };
          reviewers.push(reviewer);
          return Promise.resolve(reviewer);
        },
      ),
    },
  } as unknown as FakeDb;
}

function person(overrides: Partial<FakeReviewer> = {}): FakeReviewer {
  return {
    id: "marie",
    projectId: "project_1",
    name: "Marie",
    createdVia: "member",
    isActive: true,
    ...overrides,
  };
}

describe("upsertImportReviewer", () => {
  it.each([
    ["an invited Reviewer", person()],
    ["a Reviewer created through the API", person({ createdVia: "api" })],
    ["a Reviewer of a Video", person({ createdVia: "video" })],
  ])(
    "creates its own import Reviewer rather than attaching to %s with that name",
    async (_, holder) => {
      const reviewers = [holder];

      const reviewer = await upsertImportReviewer(
        "project_1",
        "Marie",
        fakeDb(reviewers),
      );

      expect(reviewer.id).not.toBe(holder.id);
      expect(reviewers).toContainEqual(
        expect.objectContaining({
          id: reviewer.id,
          name: "Marie",
          createdVia: "import",
        }),
      );
    },
  );

  it("reuses the import Reviewer of a previous import under that name", async () => {
    const reviewers = [person()];
    const db = fakeDb(reviewers);

    const first = await upsertImportReviewer("project_1", "Marie", db);
    const second = await upsertImportReviewer("project_1", "Marie", db);

    expect(second.id).toBe(first.id);
    expect(reviewers).toHaveLength(2);
  });

  it("reactivates a deactivated import Reviewer", async () => {
    const imported = person({
      id: "imported",
      createdVia: "import",
      isActive: false,
    });

    const reviewer = await upsertImportReviewer(
      "project_1",
      "Marie",
      fakeDb([imported]),
    );

    expect(reviewer.id).toBe("imported");
    expect(imported.isActive).toBe(true);
  });

  it("leaves the import Reviewer of another Project alone", async () => {
    const elsewhere = person({
      id: "elsewhere",
      projectId: "project_2",
      createdVia: "import",
    });

    const reviewer = await upsertImportReviewer(
      "project_1",
      "Marie",
      fakeDb([elsewhere]),
    );

    expect(reviewer.id).not.toBe("elsewhere");
  });
});
