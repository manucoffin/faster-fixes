import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";

import type { ProblemInit } from "../problem";

export const MCP_LIST_LIMIT_DEFAULT = 20;
const MCP_LIST_LIMIT_MAX = 100;

/** `limit` and `cursor`, to spread into the input of a list tool. */
export const mcpPaginationInput = {
  limit: z
    .number()
    .int()
    .min(1)
    .default(MCP_LIST_LIMIT_DEFAULT)
    // Coerced down rather than refused, as v2 does.
    .transform((limit) => Math.min(limit, MCP_LIST_LIMIT_MAX))
    .describe(
      `How many items a page holds, ${MCP_LIST_LIMIT_DEFAULT} by default and ${MCP_LIST_LIMIT_MAX} at most.`,
    ),
  cursor: z
    .string()
    .min(1)
    .optional()
    .describe(
      "The cursor the previous page ended with, sent with the same arguments. Omit it for the first page.",
    ),
};

/**
 * The sentence a page ends with when another follows, so an agent can keep
 * reading without filling its context with one long list.
 */
export function nextPageSentence(tool: string, nextCursor: string) {
  return `More results follow. Call \`${tool}\` again with the same arguments and \`cursor\` set to "${nextCursor}".`;
}

/**
 * A page as compact JSON in the v2 representation, then the sentence giving
 * the next cursor when there is one. No `structuredContent`: at least one
 * client drops images when it is present.
 */
export function jsonPageResult(
  tool: string,
  items: unknown[],
  nextCursor: string | null,
): CallToolResult {
  return {
    content: [
      { type: "text", text: JSON.stringify(items) },
      ...(nextCursor
        ? [{ type: "text" as const, text: nextPageSentence(tool, nextCursor) }]
        : []),
    ],
  };
}

/**
 * A body pointer of v2, such as `#/labels/1`, as the tool argument path it
 * designates, `labels.1`. A query pointer such as `?project=…` is kept.
 */
function argumentPath(pointer: string) {
  return pointer.startsWith("#/")
    ? pointer.slice(2).split("/").join(".")
    : pointer;
}

/**
 * A refusal as the tool error a client reads: the `detail` of the v2
 * problem, its `code`, the retry delay and the other members the problem
 * adds, and one line per faulty field with its own code.
 */
export function toolErrorResult(problem: ProblemInit): CallToolResult {
  const { retry_after: retryAfter, ...extensions } = problem.extensions ?? {};
  const lines = [
    problem.detail,
    `Code: ${problem.code}`,
    ...(typeof retryAfter === "number"
      ? [`Retry after: ${retryAfter} seconds`]
      : []),
    // A detail can point to a member, such as the Reviewer holding an address.
    ...Object.entries(extensions).map(
      ([name, value]) => `${name}: ${JSON.stringify(value)}`,
    ),
    ...(problem.errors ?? []).map(
      ({ pointer, code, detail }) =>
        `- \`${argumentPath(pointer)}\`: ${detail} (\`${code}\`)`,
    ),
  ];
  return { isError: true, content: [{ type: "text", text: lines.join("\n") }] };
}
