import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

// The MCP connections page tells a Member which tools each permission group
// opens, and the Tools page names the group of each tool. Both are written by
// hand from `MCP_PERMISSION_GROUPS`: a tool added to the catalogue, or moved
// to another group, would leave them wrong. This test reads both pages.
//
// Two seams, as in `mcp-tools-documented.test.ts`, so neither half can pass by
// construction: each reader is checked against a planted page, and the real
// pages are checked to yield something before they are compared.

vi.mock("@workspace/db", () => ({ prisma: {} }));

const { MCP_CATALOGUE } = await import("./server/api-v2/mcp/mcp-catalogue");
const { findPermissionGroupOfTool, MCP_PERMISSION_GROUPS } =
  await import("./server/auth/mcp-permission-groups");

const docsDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "content/docs/(documentation)",
);
const connectionsPage = readFileSync(
  path.join(docsDir, "concepts/mcp-connections.mdx"),
  "utf8",
);
const toolsPage = readFileSync(path.join(docsDir, "mcp/tools.mdx"), "utf8");

const TOOL_NAME = /`(\w+)`/g;

/**
 * The tools each group opens, read from the table rows of the MCP connections
 * page whose first cell is a group's label: every name in backticks in the
 * row's last cell.
 */
function toolsByGroupLabel(source: string): Map<string, Set<string>> {
  const rows = new Map<string, Set<string>>();
  for (const line of source.split("\n")) {
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    const label = cells[0];
    const tools = cells.at(-1);
    if (cells.length < 2 || !label || !tools) continue;
    rows.set(
      label,
      new Set([...tools.matchAll(TOOL_NAME)].flatMap(([, name]) => name ?? [])),
    );
  }
  return rows;
}

const TOOL_HEADING = /^#{2,3} `(\w+)`$/;
const GROUP_LINE = /^\*\*Permission group:\*\* (.+)\.$/;

/** The group line under each tool heading of the Tools page. */
function groupLabelByTool(source: string): Map<string, string> {
  const groups = new Map<string, string>();
  let tool: string | null = null;
  for (const line of source.split("\n")) {
    const heading = TOOL_HEADING.exec(line);
    if (heading?.[1]) {
      tool = heading[1];
      continue;
    }
    if (line.startsWith("#")) tool = null;
    const group = GROUP_LINE.exec(line);
    if (tool && group?.[1]) groups.set(tool, group[1]);
  }
  return groups;
}

describe("toolsByGroupLabel", () => {
  it("reads the tools in the last cell of each row, keyed by its first cell", () => {
    const page = [
      "| Group | Scopes | Tools |",
      "| --- | --- | --- |",
      "| Reply to Reviewers | `comments:reply` | `reply_to_reviewer` |",
      "",
      "Mentions `get_feedback` in a sentence.",
    ].join("\n");

    expect(toolsByGroupLabel(page).get("Reply to Reviewers")).toEqual(
      new Set(["reply_to_reviewer"]),
    );
  });
});

describe("groupLabelByTool", () => {
  it("reads the group line under a tool heading and nothing else", () => {
    const page = [
      "### `list_feedbacks`",
      "",
      "**Permission group:** Read Feedback, Comments, Projects and Reviewers.",
      "",
      "## Errors",
      "",
      "**Permission group:** Stray.",
    ].join("\n");

    expect(groupLabelByTool(page)).toEqual(
      new Map([
        ["list_feedbacks", "Read Feedback, Comments, Projects and Reviewers"],
      ]),
    );
  });
});

const groupOf = (tool: (typeof MCP_CATALOGUE)[number]) =>
  findPermissionGroupOfTool(tool)?.label;

describe("the MCP connections page", () => {
  const rows = toolsByGroupLabel(connectionsPage);

  it("has a row for every permission group", () => {
    expect(
      MCP_PERMISSION_GROUPS.filter((group) => !rows.has(group.label)).map(
        (group) => group.label,
      ),
    ).toEqual([]);
  });

  it.each(MCP_CATALOGUE.map((tool) => [tool.name, tool] as const))(
    "names %s in the row of its permission group",
    (name, tool) => {
      const label = groupOf(tool);
      expect(label).toBeDefined();
      expect(rows.get(label ?? "")?.has(name)).toBe(true);
    },
  );
});

describe("the MCP Tools page", () => {
  const groups = groupLabelByTool(toolsPage);

  it("names a permission group under its tool headings", () => {
    expect(groups.size).toBeGreaterThan(0);
  });

  it.each(MCP_CATALOGUE.map((tool) => [tool.name, tool] as const))(
    "gives %s the permission group it belongs to",
    (name, tool) => {
      expect(groups.get(name)).toBe(groupOf(tool));
    },
  );
});
