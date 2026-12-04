/** A Webhook endpoint as the management services read it. Never a secret. */
export type StoredWebhookEndpoint = {
  id: string;
  organizationId: string;
  url: string;
  description: string | null;
  /** As stored: the services keep only the types of the catalogue. */
  eventTypes: string[];
  coversAllProjects: boolean;
  /** The Projects of the chosen list, ignored when it covers every Project. */
  projects: { id: string; name: string }[];
  disabledAt: Date | null;
  disabledCause: string | null;
  createdAt: Date;
};

/**
 * What the Webhook endpoint management services read and write. Prisma in
 * production, an in-memory fake in the tests.
 */
export type WebhookEndpointStore = {
  /** The caller's role in the Organization, null when not a Member. */
  findMemberRole(input: {
    organizationId: string;
    userId: string;
  }): Promise<string | null>;
  /** Every endpoint of the Organization, Disabled ones included, oldest first. */
  listEndpoints(organizationId: string): Promise<StoredWebhookEndpoint[]>;
};
