import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

// The Tools page is the one reference of the catalogue, and nothing else ties
// it to the tools the server announces: a tool added to the catalogue would
// ship undocumented. This test reads the page and fails on a tool of the
// catalogue that no heading names.
//
// Two seams, so neither half can pass by construction: `documentedToolNames`
// is checked against a planted page, and the real page is checked to yield a
// non-empty set of names before it is compared with the catalogue.

vi.mock("@workspace/db", () => ({ prisma: {} }));

const { MCP_CATALOGUE } = await import("./server/api-v2/mcp/mcp-catalogue");

const toolsPage = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "content/docs/(documentation)/mcp/tools.mdx",
);

// A tool is documented by a heading that is its name in code, such as
// "### `list_feedbacks`".
const TOOL_HEADING = /^#{2,3} `(\w+)`$/gm;

function documentedToolNames(source: string): Set<string> {
  return new Set(
    [...source.matchAll(TOOL_HEADING)].flatMap(([, name]) => name ?? []),
  );
}

describe("documentedToolNames", () => {
  it("reads the names of the tool headings and nothing else", () => {
    const page = [
      "## Feedback",
      "",
      "### `list_feedbacks`",
      "",
      "Mentions `get_feedback` in a sentence.",
      "",
      "## `update_feedback`",
      "",
      "#### `not_a_tool`",
    ].join("\n");

    expect(documentedToolNames(page)).toEqual(
      new Set(["list_feedbacks", "update_feedback"]),
    );
  });
});

describe("the MCP Tools page", () => {
  const documented = documentedToolNames(readFileSync(toolsPage, "utf8"));

  it("names tools in its headings", () => {
    expect(documented.size).toBeGreaterThan(0);
  });

  it("documents every tool of the catalogue", () => {
    const undocumented = MCP_CATALOGUE.map(({ name }) => name).filter(
      (name) => !documented.has(name),
    );
    expect(undocumented).toEqual([]);
  });

  it("documents no tool the catalogue lacks", () => {
    const catalogue = new Set(MCP_CATALOGUE.map(({ name }) => name));
    expect([...documented].filter((name) => !catalogue.has(name))).toEqual([]);
  });
});
