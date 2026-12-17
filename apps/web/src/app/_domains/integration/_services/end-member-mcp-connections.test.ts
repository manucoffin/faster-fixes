import { describe, expect, it } from "vitest";
import { endMemberMcpConnections } from "./end-member-mcp-connections";

type Db = NonNullable<Parameters<typeof endMemberMcpConnections>[1]>;
type Row = { userId: string; clientId: string; referenceId: string };

const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const VS_CODE = "https://vscode.dev/oauth/client-metadata.json";

/** A fake database whose rows `deleteMany` filters by its `where`. */
function fakeDb(rows: Row[]) {
  const tables = { consents: [...rows], refreshTokens: [...rows] };
  const deleteFrom =
    (table: keyof typeof tables) =>
    async ({ where }: { where: Partial<Row> }) => {
      const kept = tables[table].filter((row) =>
        Object.entries(where).some(
          ([key, value]) => row[key as keyof Row] !== value,
        ),
      );
      const count = tables[table].length - kept.length;
      tables[table] = kept;
      return { count };
    };
  const db = {
    oauthConsent: { deleteMany: deleteFrom("consents") },
    oauthRefreshToken: { deleteMany: deleteFrom("refreshTokens") },
  } as unknown as Db;
  return { db, tables };
}

describe("endMemberMcpConnections", () => {
  it("deletes the Member's connections in that Organization, of every client, and no other", async () => {
    const { db, tables } = fakeDb([
      { userId: "alex", clientId: CLAUDE_CODE, referenceId: "acme" },
      { userId: "alex", clientId: VS_CODE, referenceId: "acme" },
      { userId: "alex", clientId: CLAUDE_CODE, referenceId: "globex" },
      { userId: "sam", clientId: CLAUDE_CODE, referenceId: "acme" },
    ]);

    await endMemberMcpConnections(
      { userId: "alex", organizationId: "acme" },
      db,
    );

    const left = [
      { userId: "alex", clientId: CLAUDE_CODE, referenceId: "globex" },
      { userId: "sam", clientId: CLAUDE_CODE, referenceId: "acme" },
    ];
    expect(tables.consents).toEqual(left);
    expect(tables.refreshTokens).toEqual(left);
  });
});
