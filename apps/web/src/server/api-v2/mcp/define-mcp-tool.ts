import type {
  CallToolResult,
  StandardSchemaWithJSON,
  ToolAnnotations,
} from "@modelcontextprotocol/server";
import type { z } from "zod";

import type { ApiRequestKind } from "../../rate-limit/api-request-budget";
import { ProblemError } from "../problem-error";
import {
  holdsRequiredScopes,
  type SecurityRequirement,
} from "../require-api-token-scope";
import { zodFieldErrors } from "../validation-problem";
import type { McpCaller } from "./authenticate-mcp-caller";

/** What a tool's call sees besides its arguments. */
export type McpToolContext = {
  caller: McpCaller;
  requestId: string;
  /**
   * The default Project the URL sets, an `id` or a public ID, unresolved:
   * only the tools that use it read it, through `resolveProjectFilter`.
   */
  defaultProject: string | null;
};

/**
 * The v2 operation a tool exposes, as `createApiV2Route` declares it: its
 * method, and its `security`, the one declaration of its scopes.
 */
type McpToolOperation = {
  method: string;
  security?: SecurityRequirement[];
};

/**
 * Hints for the client. No rule rests on them, except that a read-only tool
 * is charged as a read.
 */
type McpToolHints = {
  readOnly?: boolean;
  destructive?: boolean;
  /** The tool can email someone outside the Organization. */
  openWorld?: boolean;
};

type McpToolSpec<S extends z.ZodObject> = {
  name: string;
  description: string;
  operation: McpToolOperation;
  hints: McpToolHints;
  /** A condition beyond the operation's scopes, for the few tools that add one. */
  alsoRequires?: (caller: McpCaller) => boolean;
  input: S;
  call: (args: z.output<S>, context: McpToolContext) => Promise<CallToolResult>;
};

export type McpTool = {
  name: string;
  description: string;
  operation: McpToolOperation;
  kind: ApiRequestKind;
  annotations: ToolAnnotations;
  /** Announces the arguments; the call validates them itself. */
  inputSchema: StandardSchemaWithJSON;
  isAnnouncedTo: (caller: McpCaller) => boolean;
  call: (rawArgs: unknown, context: McpToolContext) => Promise<CallToolResult>;
};

/**
 * The schema as the client reads it, with a validation that accepts
 * anything: the SDK would otherwise refuse faulty arguments in its own words,
 * where a tool answers with the v2 field errors.
 */
function announcedOnly(schema: z.ZodObject): StandardSchemaWithJSON {
  const standard = schema["~standard"];
  return {
    "~standard": {
      ...standard,
      validate: (value: unknown) => ({ value }),
    },
  } as StandardSchemaWithJSON;
}

/** The arguments as `input` reads them, or the v2 `400` naming each faulty one. */
function parseArguments<S extends z.ZodObject>(input: S, rawArgs: unknown) {
  const args = rawArgs ?? {};
  const parsed = input.safeParse(args);
  if (parsed.success) return parsed.data;
  throw new ProblemError({
    status: 400,
    code: "validation_failed",
    detail: "The arguments are invalid. See each faulty one below.",
    errors: zodFieldErrors(parsed.error, args, (path) =>
      path.map(String).join("."),
    ),
  });
}

function annotationsOf(hints: McpToolHints): ToolAnnotations {
  if (hints.readOnly) return { readOnlyHint: true, openWorldHint: false };
  return {
    readOnlyHint: false,
    destructiveHint: hints.destructive ?? false,
    openWorldHint: hints.openWorld ?? false,
  };
}

/**
 * Declares a tool of the catalogue. Its scopes are read from the v2
 * operation it exposes and never written here.
 */
export function defineMcpTool<S extends z.ZodObject>(
  spec: McpToolSpec<S>,
): McpTool {
  const { security } = spec.operation;
  return {
    name: spec.name,
    description: spec.description,
    operation: spec.operation,
    kind: spec.hints.readOnly ? "read" : "write",
    annotations: annotationsOf(spec.hints),
    inputSchema: announcedOnly(spec.input),
    isAnnouncedTo: (caller) =>
      // An operation without a declaration is announced to no one.
      security !== undefined &&
      holdsRequiredScopes(caller.scopes, security) &&
      (spec.alsoRequires?.(caller) ?? true),
    call: (rawArgs, context) =>
      spec.call(parseArguments(spec.input, rawArgs), context),
  };
}
