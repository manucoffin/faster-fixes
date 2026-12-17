/** What decides whether an MCP connection is live: its refresh tokens. */
export type McpConnectionRefreshToken = {
  revoked: Date | null;
  expiresAt: Date;
};

/**
 * An MCP connection is live while one of its refresh tokens is neither
 * revoked nor expired. Once none is, it is over: it leaves the dashboard and
 * the next sign-in is a first connection.
 *
 * The one place this is decided. The dates are compared here, not in SQL,
 * since the columns hold UTC with no time zone.
 */
export function isMcpConnectionLive(
  refreshTokens: readonly McpConnectionRefreshToken[],
  now = new Date(),
) {
  return refreshTokens.some(
    (token) => !token.revoked && token.expiresAt.getTime() > now.getTime(),
  );
}
