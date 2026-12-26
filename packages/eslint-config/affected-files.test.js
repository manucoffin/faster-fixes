import { describe, expect, it } from "vitest";

import { collectAffectedFiles, decideLintScope } from "./affected-files.js";

/** `page` imports `list`, which imports `service`; `other` stands alone. */
const importsByFile = new Map([
  ["src/page.tsx", ["src/list.tsx"]],
  ["src/list.tsx", ["src/service.ts", "packages/ui/src/button.tsx"]],
  ["src/service.ts", []],
  ["src/other.ts", []],
  ["packages/ui/src/button.tsx", []],
]);

const hashes = {
  "src/page.tsx": "1",
  "src/list.tsx": "1",
  "src/service.ts": "1",
  "src/other.ts": "1",
  "packages/ui/src/button.tsx": "1",
};

const lintableFiles = new Set([
  "src/page.tsx",
  "src/list.tsx",
  "src/service.ts",
  "src/other.ts",
]);

/** @param {Partial<Parameters<typeof decideLintScope>[0]>} overrides */
function scopeFor(overrides) {
  return decideLintScope({
    previous: { key: "k", hashes },
    current: { key: "k", hashes },
    importsByFile,
    ambientFiles: new Set(),
    lintableFiles,
    ...overrides,
  });
}

describe("collectAffectedFiles", () => {
  it("follows importers through every level", () => {
    expect(collectAffectedFiles(["src/service.ts"], importsByFile)).toEqual(
      new Set(["src/service.ts", "src/list.tsx", "src/page.tsx"]),
    );
  });

  it("keeps a file nothing imports to itself", () => {
    expect(collectAffectedFiles(["src/other.ts"], importsByFile)).toEqual(
      new Set(["src/other.ts"]),
    );
  });

  it("ends on an import cycle", () => {
    const cycle = new Map([
      ["a.ts", ["b.ts"]],
      ["b.ts", ["a.ts"]],
    ]);
    expect(collectAffectedFiles(["a.ts"], cycle)).toEqual(
      new Set(["a.ts", "b.ts"]),
    );
  });
});

describe("decideLintScope", () => {
  it("lints everything when no clean run was recorded", () => {
    expect(scopeFor({ previous: null })).toMatchObject({ kind: "all" });
  });

  it("lints everything when the rules or settings changed", () => {
    expect(scopeFor({ current: { key: "other", hashes } })).toMatchObject({
      kind: "all",
    });
  });

  it("lints nothing when no file changed", () => {
    expect(scopeFor({})).toEqual({ kind: "none" });
  });

  it("lints a changed file and the files that import it, unchanged or not", () => {
    const current = { key: "k", hashes: { ...hashes, "src/service.ts": "2" } };
    expect(scopeFor({ current })).toEqual({
      kind: "some",
      files: ["src/list.tsx", "src/page.tsx", "src/service.ts"],
      changedCount: 1,
    });
  });

  it("lints the importers of a changed file that this workspace does not lint", () => {
    const current = {
      key: "k",
      hashes: { ...hashes, "packages/ui/src/button.tsx": "2" },
    };
    expect(scopeFor({ current })).toEqual({
      kind: "some",
      files: ["src/list.tsx", "src/page.tsx"],
      changedCount: 1,
    });
  });

  it("lints a new file", () => {
    const current = { key: "k", hashes: { ...hashes, "src/new.ts": "1" } };
    expect(
      scopeFor({
        current,
        lintableFiles: new Set([...lintableFiles, "src/new.ts"]),
      }),
    ).toEqual({ kind: "some", files: ["src/new.ts"], changedCount: 1 });
  });

  it("lints everything when a file was removed", () => {
    const { "src/other.ts": _removed, ...rest } = hashes;
    expect(scopeFor({ current: { key: "k", hashes: rest } })).toMatchObject({
      kind: "all",
    });
  });

  it("lints everything when a changed file declares global types", () => {
    const current = { key: "k", hashes: { ...hashes, "src/other.ts": "2" } };
    expect(
      scopeFor({ current, ambientFiles: new Set(["src/other.ts"]) }),
    ).toMatchObject({ kind: "all" });
  });
});
