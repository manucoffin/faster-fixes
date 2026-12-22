import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// The API a developer calls from their own tools was presented as the "Agent
// API", authenticated by an "Agent token", and both docs pages moved to new
// slugs (ADR-0031). Nothing technical moved: the path `/api/v1/agent`, the
// `ff_agent_` prefix, the code identifiers and the `[agent-api]` log tags keep
// their names. This test holds the copy a reader sees to the new names, so the
// rename does not erode one page at a time.
//
// The Widget's own API was likewise presented as the "Feedback API", which read
// as a second public API; its docs page is now the Widget API.
//
// Prose is matched only with a space between the two words, which keeps
// identifiers (`agentToken`) and import paths (`agent-tokens`) out of reach.
// The redirects in `next.config.mjs` must name the former URLs and sit outside
// the scanned folders.
//
// Two seams, as in `mdx-no-em-dash.test.ts`, so neither half can pass by
// construction: `formerApiNamesIn` against planted content, `filesIn` against
// the tree, and the tree is then run through both.

const sourceDir = path.dirname(fileURLToPath(import.meta.url));

const SCANNED = [
  { directory: "content/docs", extension: ".mdx" },
  { directory: "content/blog", extension: ".mdx" },
  { directory: "app/(docs)", extension: ".tsx" },
  { directory: "app/(public)", extension: ".tsx" },
  { directory: "app/(authenticated)", extension: ".tsx" },
  { directory: "app/admin", extension: ".tsx" },
] as const;

const FORMER_NAME_RE =
  /\bagent\s+api\b|\bagent\s+tokens?\b|\bfeedback\s+api\b|\/docs\/api-reference\/(?:agent|feedback)-api\b|\/docs\/concepts\/agent-tokens\b/i;

type FormerName = { readonly file: string; readonly line: number };

/** Every line of a source naming the API or its token by a former name. */
function formerApiNamesIn(file: string, source: string): FormerName[] {
  return source
    .split("\n")
    .flatMap((text, index) =>
      FORMER_NAME_RE.test(text) ? [{ file, line: index + 1 }] : [],
    );
}

function filesIn(directory: string, extension: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return filesIn(entryPath, extension);
    return entry.name.endsWith(extension) ? [entryPath] : [];
  });
}

function relative(file: string) {
  return path.relative(sourceDir, file).replace(/\\/g, "/");
}

describe("formerApiNamesIn", () => {
  it.each([
    "Read Feedback with the Agent API.",
    "Read Feedback with the agent API.",
    "Create an Agent token first.",
    "Revoke your agent tokens.",
    "AGENT  TOKENS",
    "Submit Feedback through the Feedback API.",
  ])("finds the former name in %j", (text) => {
    expect(formerApiNamesIn("docs/page.mdx", text)).toEqual([
      { file: "docs/page.mdx", line: 1 },
    ]);
  });

  it.each([
    "[Agent API](/docs/api-reference/agent-api)",
    'href="/docs/api-reference/agent-api#authentication"',
    "See [the tokens page](/docs/concepts/agent-tokens).",
    "https://fasterfixes.com/docs/concepts/agent-tokens",
    "[Feedback API](/docs/api-reference/feedback-api)",
  ])("finds the former URL in %j", (text) => {
    expect(formerApiNamesIn("docs/page.mdx", text)).toHaveLength(1);
  });

  it("names the line, once per line", () => {
    const found = formerApiNamesIn(
      "blog/post.mdx",
      ["# Title", "", "The Agent API takes an Agent token."].join("\n"),
    );

    expect(found).toEqual([{ file: "blog/post.mdx", line: 3 }]);
  });

  it("ignores identifiers, paths and the technical names that did not move", () => {
    const found = formerApiNamesIn(
      "app/page.tsx",
      [
        "const agentToken = await readAgentToken(id);",
        'import { AgentTokensSection } from "./_features/agent-tokens";',
        "curl https://fasterfixes.com/api/v1/agent/feedbacks",
        'Authorization: Bearer ff_agent_abc123"',
        "console.info(`[agent-api] feedbacks:list`);",
        "Read Feedback with the REST API and an API token.",
        "curl https://fasterfixes.com/api/v1/feedback",
        "See [Widget API](/docs/api-reference/widget-api).",
        "The Status was changed by an agent.",
      ].join("\n"),
    );

    expect(found).toEqual([]);
  });
});

describe("the docs, blog and page copy of this app", () => {
  const files = SCANNED.flatMap(({ directory, extension }) =>
    filesIn(path.join(sourceDir, directory), extension),
  );

  // Without this, a scan that walked nothing would satisfy the assertion below.
  it("finds the renamed pages and the token section", () => {
    expect(files.map(relative)).toEqual(
      expect.arrayContaining([
        "content/docs/api-reference/(api)/rest-api.mdx",
        "content/docs/api-reference/(api)/widget-api.mdx",
        "content/docs/(documentation)/concepts/api-tokens.mdx",
        "content/blog/marker-io-alternatives.mdx",
        "app/(public)/integrations/mcp/_features/mcp-faq-section.tsx",
        "app/(authenticated)/developers/api-keys/_features/api-keys-tabs.client.tsx",
        "app/admin/(dashboard)/_features/adoption-card/adoption-card.client.tsx",
      ]),
    );
  });

  it("names neither the Agent API, an Agent token, the Feedback API nor a former docs URL", () => {
    const found = files.flatMap((file) =>
      formerApiNamesIn(relative(file), readFileSync(file, "utf8")),
    );
    const named = found.map(({ file, line }) => `${file}:${line}`);

    expect(named, `former names found: ${named.join(", ")}`).toEqual([]);
  });
});
