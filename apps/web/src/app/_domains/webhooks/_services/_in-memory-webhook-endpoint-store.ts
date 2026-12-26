import type {
  NewWebhookEndpoint,
  StoredWebhookEndpoint,
  WebhookEndpointStore,
} from "./_webhook-endpoint-store";

type Member = { organizationId: string; userId: string; role: string };
type Project = { id: string; organizationId: string; name: string };
type User = { id: string; name: string };
export type StoredSigningSecret = {
  id: string;
  endpointId: string;
  secretEncrypted: string;
  createdAt: Date;
  expiresAt: Date | null;
};

/**
 * A Webhook endpoint store over arrays, for tests: `members`, `projects`,
 * `endpoints`, `signingSecrets` and `users` hold the current state.
 */
export function inMemoryWebhookEndpointStore({
  members = [],
  projects = [],
  endpoints = [],
  signingSecrets = [],
  users = [],
}: {
  members?: Member[];
  projects?: Project[];
  endpoints?: StoredWebhookEndpoint[];
  signingSecrets?: StoredSigningSecret[];
  /** The Users a disable can name, by id. */
  users?: User[];
} = {}) {
  const state = {
    members: [...members],
    projects: [...projects],
    endpoints: endpoints.map((endpoint) => ({ ...endpoint })),
    signingSecrets: signingSecrets.map((secret) => ({ ...secret })),
    users: [...users],
  };
  let created = 0;
  let rotated = 0;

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
    listEndpointPage({ organizationId, sort, after, take }) {
      const sign = sort.direction === "asc" ? 1 : -1;
      const compare = (
        a: { value: Date; id: string },
        b: { value: Date; id: string },
      ) =>
        sign *
        (a.value.getTime() - b.value.getTime() || a.id.localeCompare(b.id));
      const positionOf = (endpoint: StoredWebhookEndpoint) => ({
        value: endpoint[sort.field],
        id: endpoint.id,
      });
      return Promise.resolve(
        state.endpoints
          .filter((endpoint) => endpoint.organizationId === organizationId)
          .filter(
            (endpoint) => !after || compare(positionOf(endpoint), after) > 0,
          )
          .sort((a, b) => compare(positionOf(a), positionOf(b)))
          .slice(0, take)
          .map((endpoint) => ({ ...endpoint })),
      );
    },
    findEndpoint(endpointId) {
      const endpoint = state.endpoints.find((e) => e.id === endpointId);
      return Promise.resolve(endpoint ? { ...endpoint } : null);
    },
    listSigningSecretStates(endpointId) {
      return Promise.resolve(
        state.signingSecrets
          .filter((secret) => secret.endpointId === endpointId)
          .map(({ id, createdAt, expiresAt }) => ({
            id,
            createdAt,
            expiresAt,
          })),
      );
    },
    findCurrentSigningSecret(endpointId) {
      const current = state.signingSecrets
        .filter(
          (secret) =>
            secret.endpointId === endpointId && secret.expiresAt === null,
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
      return Promise.resolve(current?.secretEncrypted ?? null);
    },
    rotateSigningSecret({
      endpointId,
      replacedId,
      replacedExpiresAt,
      deletedIds,
      secretEncrypted,
      createdAt,
    }) {
      // In place, so the arrays handed to the test see the change.
      removeWhere(
        state.signingSecrets,
        (secret) =>
          secret.endpointId === endpointId && deletedIds.includes(secret.id),
      );
      const replaced = state.signingSecrets.find(
        (secret) =>
          secret.endpointId === endpointId && secret.id === replacedId,
      );
      if (replaced) replaced.expiresAt = replacedExpiresAt;
      rotated += 1;
      state.signingSecrets.push({
        id: `rotated_secret_${rotated}`,
        endpointId,
        secretEncrypted,
        createdAt,
        expiresAt: null,
      });
      return Promise.resolve();
    },
    deleteSigningSecrets({ endpointId, secretIds }) {
      removeWhere(
        state.signingSecrets,
        (secret) =>
          secret.endpointId === endpointId && secretIds.includes(secret.id),
      );
      return Promise.resolve();
    },
    countEndpoints(organizationId) {
      return Promise.resolve(
        state.endpoints.filter(
          (endpoint) => endpoint.organizationId === organizationId,
        ).length,
      );
    },
    findProjectIds({ organizationId, projectIds }) {
      return Promise.resolve(
        state.projects
          .filter(
            (project) =>
              project.organizationId === organizationId &&
              projectIds.includes(project.id),
          )
          .map((project) => project.id),
      );
    },
    createEndpoint(endpoint: NewWebhookEndpoint) {
      created += 1;
      const stored: StoredWebhookEndpoint = {
        id: `created_endpoint_${created}`,
        organizationId: endpoint.organizationId,
        url: endpoint.url,
        description: endpoint.description,
        eventTypes: [...endpoint.eventTypes],
        coversAllProjects: endpoint.coversAllProjects,
        projects: projectsNamed(state.projects, endpoint.projectIds),
        payloadVersion: endpoint.payloadVersion,
        disabledAt: null,
        disabledCause: null,
        disabledBy: null,
        disabledByToken: null,
        failingSince: null,
        failureEmailSent: false,
        createdAt: endpoint.createdAt,
        updatedAt: endpoint.createdAt,
      };
      state.endpoints.push(stored);
      state.signingSecrets.push({
        id: `created_secret_${created}`,
        endpointId: stored.id,
        secretEncrypted: endpoint.secretEncrypted,
        createdAt: endpoint.createdAt,
        expiresAt: null,
      });
      return Promise.resolve({ ...stored });
    },
    updateEndpoint({ endpointId, projectIds, state: next, ...changes }) {
      // In place, so the arrays handed to the test see the change.
      const endpoint = state.endpoints.find((e) => e.id === endpointId);
      if (endpoint) {
        Object.assign(endpoint, {
          ...changes,
          eventTypes: [...changes.eventTypes],
          projects: projectsNamed(state.projects, projectIds),
        });
        if (next === "enabled") Object.assign(endpoint, ENABLED);
        else if (next) {
          const user = state.users.find((u) => u.id === next.disabledById);
          Object.assign(endpoint, {
            disabledAt: next.disabledAt,
            disabledCause: "member",
            disabledBy: user ? { ...user } : null,
            disabledByToken: next.disabledByToken
              ? { ...next.disabledByToken }
              : null,
          });
        }
      }
      return Promise.resolve();
    },
    deleteEndpoint(endpointId) {
      // In place, so the arrays handed to the test see the cascade.
      removeWhere(state.endpoints, (endpoint) => endpoint.id === endpointId);
      removeWhere(
        state.signingSecrets,
        (secret) => secret.endpointId === endpointId,
      );
      return Promise.resolve();
    },
    disableEndpoint({ endpointId, disabledAt, disabledCause, disabledById }) {
      // In place, so the arrays handed to the test see the change.
      const endpoint = state.endpoints.find((e) => e.id === endpointId);
      if (endpoint) {
        const user = state.users.find((u) => u.id === disabledById);
        Object.assign(endpoint, {
          disabledAt,
          disabledCause,
          disabledBy: user ? { ...user } : null,
        });
      }
      return Promise.resolve();
    },
    enableEndpoint(endpointId) {
      const endpoint = state.endpoints.find((e) => e.id === endpointId);
      if (endpoint) {
        Object.assign(endpoint, ENABLED);
      }
      return Promise.resolve();
    },
  };

  return { store, ...state };
}

const ENABLED = {
  disabledAt: null,
  disabledCause: null,
  disabledBy: null,
  disabledByToken: null,
  failingSince: null,
  failureEmailSent: false,
} satisfies Partial<StoredWebhookEndpoint>;

// Ordered by name, as the Prisma store reads them.
function projectsNamed(projects: Project[], projectIds: string[]) {
  return projects
    .filter((project) => projectIds.includes(project.id))
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function removeWhere<T>(items: T[], matches: (item: T) => boolean) {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (matches(items[index] as T)) items.splice(index, 1);
  }
}

let sequence = 0;

/** A stored endpoint with every field defaulted, for tests. */
export function buildStoredWebhookEndpoint(
  overrides: Partial<StoredWebhookEndpoint> = {},
): StoredWebhookEndpoint {
  sequence += 1;
  const createdAt = new Date(Date.UTC(2026, 11, 1, 0, sequence));
  return {
    id: `endpoint_${sequence}`,
    organizationId: "org_1",
    url: `https://example.com/hooks/${sequence}`,
    description: null,
    eventTypes: ["feedback.created"],
    coversAllProjects: true,
    projects: [],
    payloadVersion: 1,
    disabledAt: null,
    disabledCause: null,
    disabledBy: null,
    disabledByToken: null,
    failingSince: null,
    failureEmailSent: false,
    createdAt,
    ...overrides,
    updatedAt: overrides.updatedAt ?? overrides.createdAt ?? createdAt,
  };
}

/** An owner, an admin and a member of `org_1`, and an owner of `org_2`. */
export const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

/** An API token of `org_1` covering every Project, as a Webhook manager. */
export function apiTokenManager(
  overrides: { organizationId?: string; coversEveryProject?: boolean } = {},
) {
  return {
    apiToken: {
      id: "token_1",
      name: "Release bot",
      organizationId: "org_1",
      coversEveryProject: true,
      ...overrides,
    },
  };
}

// Reversible and visibly not the plain value, so a test can tell both apart.
export const cipher = {
  encrypt: (plain: string) => `encrypted:${plain}`,
  decrypt: (payload: string) => payload.replace(/^encrypted:/, ""),
};
