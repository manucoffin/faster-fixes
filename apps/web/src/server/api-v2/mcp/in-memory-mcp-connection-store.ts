/**
 * The MCP connection store over the tables of Better Auth's memory adapter,
 * for the scripted client's tests. The Projects are read from a `project`
 * table of the same memory, which the test fills.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import type {
  McpConnectionStore,
  StoredMcpConnection,
} from "./mcp-connection-store";

type Row = Record<string, unknown>;
type MemoryDatabase = Record<string, Row[]>;

function asDate(value: unknown) {
  return value instanceof Date ? value : null;
}

export function createInMemoryMcpConnectionStore(
  db: MemoryDatabase,
): McpConnectionStore {
  return {
    async findConnection({
      userId,
      clientId,
      organizationId,
    }): Promise<StoredMcpConnection | null> {
      const consent = db.oauthConsent?.find(
        (row) =>
          row.userId === userId &&
          row.clientId === clientId &&
          row.referenceId === organizationId,
      );
      if (!consent) return null;

      const client = db.oauthClient?.find((row) => row.clientId === clientId);
      const membership = db.member?.find(
        (row) => row.userId === userId && row.organizationId === organizationId,
      );
      const user = db.user?.find((row) => row.id === userId);
      return {
        consentId: String(consent.id),
        createdAt: consent.createdAt as Date,
        scopes: (consent.scopes as string[] | undefined) ?? [],
        clientName: typeof client?.name === "string" ? client.name : null,
        role: typeof membership?.role === "string" ? membership.role : null,
        user: user
          ? {
              banned: user.banned === true,
              banExpires: asDate(user.banExpires),
            }
          : null,
        projects: (db.project ?? [])
          .filter((row) => row.organizationId === organizationId)
          .map((row) => ({
            id: String(row.id),
            publicId: String(row.publicId),
          })),
      };
    },

    async recordLastUse(consentId, at) {
      const consent = db.oauthConsent?.find((row) => row.id === consentId);
      if (consent) consent.lastUsedAt = at;
    },

    async endConnection({ userId, clientId, organizationId }) {
      const isOfConnection = (row: Row) =>
        row.userId === userId &&
        row.clientId === clientId &&
        row.referenceId === organizationId;
      for (const table of ["oauthConsent", "oauthRefreshToken"]) {
        db[table] = (db[table] ?? []).filter((row) => !isOfConnection(row));
      }
    },
  };
}
