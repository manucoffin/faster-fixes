import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  type ApiV1Deprecation,
  getApiV1Deprecation,
} from "@/app/_constants/api-v1-deprecation";

// The post announcing API v2, the MCP server and the end of v1 goes out on the
// production day, the day the commit sets the dates of the end of v1. This
// check ties the two: the post stays a draft while the dates are unset, and
// once they are, it is published and dated the day the deprecation starts.

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const POST_PATH = path.join(
  sourceDir,
  "content/blog/api-v2-remote-mcp-server.mdx",
);

function frontmatterOf(source: string): string {
  return source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
}

/** What is wrong with the post's publication for these dates, if anything. */
function publicationProblem(
  source: string,
  deprecation: ApiV1Deprecation | null,
): string | null {
  const frontmatter = frontmatterOf(source);
  const isDraft = /^draft: true$/m.test(frontmatter);
  const date = frontmatter.match(/^date: "?(\d{4}-\d{2}-\d{2})"?$/m)?.[1];

  if (!deprecation) {
    return isDraft ? null : "the dates are unset: keep `draft: true`";
  }
  if (isDraft) return "the dates are set: remove `draft: true`";
  const day = deprecation.deprecatedAt.toISOString().slice(0, 10);
  return date === day ? null : `the dates are set: date the post "${day}"`;
}

describe("publicationProblem", () => {
  const post = (lines: string) => `---\ntitle: A\n${lines}\n---\n\nBody.\n`;
  const deprecation: ApiV1Deprecation = {
    deprecatedAt: new Date("2027-01-12T00:00:00Z"),
    sunsetAt: new Date("2028-01-12T00:00:00Z"),
  };

  it("wants a draft while the dates are unset", () => {
    expect(
      publicationProblem(post('date: "2026-12-16"\ndraft: true'), null),
    ).toBeNull();
    expect(publicationProblem(post('date: "2026-12-16"'), null)).toMatch(
      /keep `draft: true`/,
    );
  });

  it("wants the post published on the day the deprecation starts", () => {
    expect(
      publicationProblem(post('date: "2027-01-12"'), deprecation),
    ).toBeNull();
    expect(
      publicationProblem(post('date: "2027-01-12"\ndraft: true'), deprecation),
    ).toMatch(/remove `draft: true`/);
    expect(publicationProblem(post('date: "2026-12-16"'), deprecation)).toMatch(
      /2027-01-12/,
    );
  });

  it("does not read a draft outside the frontmatter", () => {
    expect(
      publicationProblem(`${post('date: "2026-12-16"')}draft: true\n`, null),
    ).toMatch(/keep `draft: true`/);
  });
});

describe("the post announcing the end of v1", () => {
  it("is published with the dates of the end of v1", () => {
    const source = readFileSync(POST_PATH, "utf8");
    expect(frontmatterOf(source)).toMatch(/^title: /m);
    expect(publicationProblem(source, getApiV1Deprecation())).toBeNull();
  });
});
