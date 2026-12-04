import type {
  StoredWebhookEndpoint,
  WebhookEndpointStore,
} from "./_webhook-endpoint-store";

type Member = { organizationId: string; userId: string; role: string };

/**
 * A Webhook endpoint store over arrays, for tests: `endpoints` and `members`
 * hold the current state.
 */
export function inMemoryWebhookEndpointStore({
  members = [],
  endpoints = [],
}: {
  members?: Member[];
  endpoints?: StoredWebhookEndpoint[];
} = {}) {
  const state = {
    members: [...members],
    endpoints: endpoints.map((endpoint) => ({ ...endpoint })),
  };

  const store: WebhookEndpointStore = {
    findMemberRole({ organizationId, userId }) {
      const member = state.members.find(
        (m) => m.organizationId === organizationId && m.userId === userId,
      );
      return Promise.resolve(member?.role ?? null);
    },
    listEndpoints(organizationId) {
      return Promise.resolve(
        state.endpoints
          .filter((endpoint) => endpoint.organizationId === organizationId)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map((endpoint) => ({ ...endpoint })),
      );
    },
  };

  return { store, ...state };
}

let sequence = 0;

/** A stored endpoint with every field defaulted, for tests. */
export function buildStoredWebhookEndpoint(
  overrides: Partial<StoredWebhookEndpoint> = {},
): StoredWebhookEndpoint {
  sequence += 1;
  return {
    id: `endpoint_${sequence}`,
    organizationId: "org_1",
    url: `https://example.com/hooks/${sequence}`,
    description: null,
    eventTypes: ["feedback.created"],
    coversAllProjects: true,
    projects: [],
    disabledAt: null,
    disabledCause: null,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, sequence)),
    ...overrides,
  };
}
