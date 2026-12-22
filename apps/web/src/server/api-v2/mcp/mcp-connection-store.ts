/** Which MCP connection an access token names. */
export type McpConnectionKey = {
  userId: string;
  clientId: string;
  organizationId: string;
};

/**
 * What a call reads of its MCP connection, as stored: the consent, the
 * membership, the User and the Projects. The decision on them is not the
 * store's.
 */
export type StoredMcpConnection = {
  consentId: string;
  /** When the connection began. Connecting again while it exists keeps it. */
  createdAt: Date;
  /** The scopes the Member accepted, before the Role narrows them. */
  scopes: string[];
  /** The client's name, as its metadata document gives it. */
  clientName: string | null;
  /** The Member's Role in the Organization, `null` when no longer a Member. */
  role: string | null;
  /** `null` when the User is gone. */
  user: { banned: boolean; banExpires: Date | null } | null;
  /** Every Project of the Organization. */
  projects: { id: string; publicId: string }[];
};

/**
 * Our reads and writes of an MCP connection. Prisma in production, an
 * in-memory implementation over Better Auth's memory adapter in the tests.
 */
export type McpConnectionStore = {
  /** The connection with its consent, `null` when no consent matches. */
  findConnection(key: McpConnectionKey): Promise<StoredMcpConnection | null>;
  /** Stamps the consent with the moment of a call. */
  recordLastUse(consentId: string, at: Date): Promise<void>;
  /**
   * Ends the connection: deletes its consent and its refresh tokens together,
   * since a consent deleted alone would still let the client refresh.
   */
  endConnection(key: McpConnectionKey): Promise<void>;
};
