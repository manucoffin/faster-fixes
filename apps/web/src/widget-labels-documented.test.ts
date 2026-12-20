import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { DEFAULT_LABELS } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

// A developer translates the Widget from the labels tables of the
// customization page, and nothing else ties those tables to the Widget's
// default labels: a key added to the Widget would ship undocumented. This test
// reads the page and fails on a key of `DEFAULT_LABELS` that no table lists.
//
// Two seams, so neither half can pass by construction: `documentedLabelKeys`
// is checked against planted tables, and the real page is checked to yield a
// non-empty set of keys before it is compared with the defaults.

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const customizationPage = path.join(
  sourceDir,
  "content/docs/(documentation)/widget/customization.mdx",
);

// The labels tables run from this heading to the next `##` section.
const LABELS_SECTION = /^## Labels$([\s\S]*?)(?=^## )/m;
const ROW_KEY = /^\|\s*`(\w+)`\s*\|/gm;

/** The keys named in the first column of the tables of the Labels section. */
function documentedLabelKeys(source: string): Set<string> {
  const section = LABELS_SECTION.exec(source)?.[1] ?? "";
  return new Set(
    [...section.matchAll(ROW_KEY)].flatMap(([, key]) => key ?? []),
  );
}

function undocumentedKeys(source: string, keys: readonly string[]) {
  const documented = documentedLabelKeys(source);
  return keys.filter((key) => !documented.has(key));
}

describe("documentedLabelKeys", () => {
  const page = [
    "## Labels",
    "",
    "| Key | Default | Used for |",
    "| --- | --- | --- |",
    '| `submitButton` | `"Submit"` | Submit button |',
    "",
    "### Narrated Recording labels",
    "",
    "| Key | Default | Used for |",
    "| --- | --- | --- |",
    '| `narratedSent` | `"Recording sent."` | Title |',
    "",
    "## Color",
    "",
    "| Value | Placement |",
    "| --- | --- |",
    "| `bottom-right` | Corner |",
    "| `cancelButton` | Not a label table |",
  ].join("\n");

  it("reads the key of each row of every table of the Labels section", () => {
    expect([...documentedLabelKeys(page)]).toEqual([
      "submitButton",
      "narratedSent",
    ]);
  });

  it("names a key missing from the tables", () => {
    expect(
      undocumentedKeys(page, ["submitButton", "narratedSent", "cancelButton"]),
    ).toEqual(["cancelButton"]);
  });

  it("finds nothing on a page with no Labels section", () => {
    expect(documentedLabelKeys("# Customization\n\n## Color\n").size).toBe(0);
  });
});

describe("the customization page", () => {
  const source = readFileSync(customizationPage, "utf8");
  const keys = Object.keys(DEFAULT_LABELS);

  // Without this, a scan that read nothing would leave nothing to compare.
  it("yields label keys, and the Widget has default labels", () => {
    expect(documentedLabelKeys(source).size).toBeGreaterThan(0);
    expect(keys.length).toBeGreaterThan(0);
  });

  it("documents every key of the Widget's default labels", () => {
    const missing = undocumentedKeys(source, keys);

    expect(
      missing,
      `labels missing from content/docs/(documentation)/widget/customization.mdx: ${missing.join(", ")}`,
    ).toEqual([]);
  });
});
