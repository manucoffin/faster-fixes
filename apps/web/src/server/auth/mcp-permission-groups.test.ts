import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2/api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const {
  findPermissionGroupOfTool,
  listHeldPermissionGroups,
  listOfferedPermissionGroups,
  MCP_CONNECTION_SCOPES,
  narrowScopesToRole,
} = await import("./mcp-permission-groups");
const { MCP_CATALOGUE } = await import("../api-v2/mcp/mcp-catalogue");

const ids = (groups: readonly { id: string }[]) =>
  groups.map((group) => group.id);

describe("Permission groups", () => {
  it("offers every group to an owner and an admin who are asked for all scopes", () => {
    for (const role of ["owner", "admin"]) {
      expect(
        ids(
          listOfferedPermissionGroups({
            requestedScopes: MCP_CONNECTION_SCOPES,
            role,
          }),
        ),
      ).toEqual(["read", "triage", "reply", "manage"]);
    }
  });

  it("does not offer a member the group that manages Projects and Reviewers", () => {
    expect(
      ids(
        listOfferedPermissionGroups({
          requestedScopes: MCP_CONNECTION_SCOPES,
          role: "member",
        }),
      ),
    ).toEqual(["read", "triage", "reply"]);
  });

  it("offers a group only when the client asked for all its scopes", () => {
    expect(
      ids(
        listOfferedPermissionGroups({
          requestedScopes: [
            "feedbacks:read",
            "comments:read",
            "projects:read",
            "reviewers:read",
            "feedbacks:write",
          ],
          role: "owner",
        }),
      ),
    ).toEqual(["read"]);
  });

  it("narrows a member's scopes to what the dashboard lets them do", () => {
    expect(
      narrowScopesToRole(
        ["feedbacks:read", "projects:write", "reviewers:write"],
        "member",
      ),
    ).toEqual(["feedbacks:read"]);
    expect(narrowScopesToRole(["projects:write"], "admin")).toEqual([
      "projects:write",
    ]);
  });

  it("reads the groups a set of scopes holds", () => {
    expect(
      ids(
        listHeldPermissionGroups([
          "feedbacks:write",
          "comments:write",
          "offline_access",
        ]),
      ),
    ).toEqual(["triage"]);
  });
});

describe("The tool catalogue", () => {
  it.each(MCP_CATALOGUE.map((tool) => [tool.name, tool] as const))(
    "%s belongs to a permission group",
    (_name, tool) => {
      expect(findPermissionGroupOfTool(tool)).not.toBeNull();
    },
  );

  it("opens reply_to_reviewer through Reply to Reviewers, not through triage", () => {
    const reply = MCP_CATALOGUE.find(
      (tool) => tool.name === "reply_to_reviewer",
    );
    expect(reply && findPermissionGroupOfTool(reply)?.id).toBe("reply");
  });

  it("opens the tools that manage Projects and Reviewers through the admin group only", () => {
    const managing = MCP_CATALOGUE.filter(
      (tool) => findPermissionGroupOfTool(tool)?.id === "manage",
    ).map((tool) => tool.name);

    expect(managing).toHaveLength(6);
  });
});
