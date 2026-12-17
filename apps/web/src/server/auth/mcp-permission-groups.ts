import type { ApiTokenScope } from "@/server/api-tokens/has-api-token-scope";
import type { McpTool } from "@/server/api-v2/mcp/define-mcp-tool";
import {
  holdsRequiredScopes,
  type SecurityRequirement,
} from "@/server/api-v2/require-api-token-scope";

/**
 * What a Member lets an MCP client do, in four groups of the scopes of API
 * tokens. The one definition the consent page, the dashboard and the docs
 * read. No webhook scope: no tool uses one.
 */
export const MCP_PERMISSION_GROUPS = [
  {
    id: "read",
    label: "Read Feedback, Comments, Projects and Reviewers",
    scopes: [
      "feedbacks:read",
      "comments:read",
      "projects:read",
      "reviewers:read",
    ],
    requires: null,
    adminOnly: false,
  },
  {
    id: "triage",
    label: "Triage Feedback and write Internal notes",
    scopes: ["feedbacks:write", "comments:write"],
    requires: null,
    adminOnly: false,
  },
  {
    id: "reply",
    label: "Reply to Reviewers",
    scopes: ["comments:reply"],
    // As `comments:reply` needs `comments:write` on an API token.
    requires: "triage",
    adminOnly: false,
  },
  {
    id: "manage",
    label: "Manage Projects and Reviewers",
    scopes: ["projects:write", "reviewers:write"],
    requires: null,
    adminOnly: true,
  },
] as const satisfies readonly {
  id: string;
  label: string;
  scopes: readonly ApiTokenScope[];
  requires: string | null;
  adminOnly: boolean;
}[];

export type McpPermissionGroup = (typeof MCP_PERMISSION_GROUPS)[number];

/** The scopes an MCP connection may hold: those of the four groups. */
export const MCP_CONNECTION_SCOPES: readonly ApiTokenScope[] =
  MCP_PERMISSION_GROUPS.flatMap((group) => group.scopes);

/** `owner` and `admin` manage Projects and Reviewers in the dashboard. */
function canManage(role: string) {
  return role === "owner" || role === "admin";
}

/** Whether a Member of `role` may be given `group`. */
export function isPermissionGroupOpenTo(
  group: McpPermissionGroup,
  role: string,
) {
  return !group.adminOnly || canManage(role);
}

/**
 * The scopes of a call: those on the MCP connection, narrowed by the Role of
 * the moment, so a connection never does more than its Member can do in the
 * dashboard.
 */
export function narrowScopesToRole(scopes: readonly string[], role: string) {
  const closed = new Set<string>(
    MCP_PERMISSION_GROUPS.filter(
      (group) => !isPermissionGroupOpenTo(group, role),
    ).flatMap((group) => group.scopes),
  );
  return scopes.filter((scope) => !closed.has(scope));
}

/**
 * The groups the consent page offers: those the Role opens and whose every
 * scope the client asked for, since a consent cannot exceed the request.
 */
export function listOfferedPermissionGroups({
  requestedScopes,
  role,
}: {
  requestedScopes: readonly string[];
  role: string;
}) {
  return MCP_PERMISSION_GROUPS.filter(
    (group) =>
      isPermissionGroupOpenTo(group, role) &&
      group.scopes.every((scope) => requestedScopes.includes(scope)),
  );
}

/** The groups whose every scope `scopes` holds. */
export function listHeldPermissionGroups(scopes: readonly string[]) {
  return MCP_PERMISSION_GROUPS.filter((group) =>
    group.scopes.every((scope) => scopes.includes(scope)),
  );
}

/** A group's scopes, with those of the group it requires. */
function scopesWithRequired(group: McpPermissionGroup) {
  const required = MCP_PERMISSION_GROUPS.find(
    (other) => other.id === group.requires,
  );
  return [...group.scopes, ...(required?.scopes ?? [])];
}

/**
 * The group that opens an operation: the first whose scopes, with those of
 * the group it requires, satisfy its `security`. `null` when none does.
 */
function findPermissionGroupOfOperation(security: SecurityRequirement[]) {
  return (
    MCP_PERMISSION_GROUPS.find((group) =>
      holdsRequiredScopes(scopesWithRequired(group), security),
    ) ?? null
  );
}

/**
 * The group that opens a tool: the first whose scopes, with those of the
 * group it requires, get the tool listed to a Member, so a tool's own extra
 * condition counts, such as `comments:reply` for `reply_to_reviewer`. A tool
 * no group lists, `update_feedback_status`, which gives way to
 * `update_feedback`, takes the group of its operation. `null` when none does.
 */
export function findPermissionGroupOfTool(
  tool: Pick<McpTool, "operation" | "isAnnouncedTo">,
) {
  return (
    MCP_PERMISSION_GROUPS.find((group) =>
      tool.isAnnouncedTo({
        organizationId: "",
        scopes: scopesWithRequired(group),
        projects: [],
        coveredProjectIds: null,
        actor: { kind: "user", userId: "", clientName: "" },
      }),
    ) ?? findPermissionGroupOfOperation(tool.operation.security ?? [])
  );
}
