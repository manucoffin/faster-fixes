import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import type {
  StoredWebhookEndpoint,
  WebhookEndpointChanges,
  WebhookEndpointStore,
} from "./_webhook-endpoint-store";

const STORED_ENDPOINT_SELECT = {
  id: true,
  organizationId: true,
  url: true,
  description: true,
  eventTypes: true,
  coversAllProjects: true,
  payloadVersion: true,
  disabledAt: true,
  disabledCause: true,
  disabledBy: { select: { id: true, name: true } },
  disabledByTokenId: true,
  disabledByTokenName: true,
  failingSince: true,
  failureEmailSent: true,
  createdAt: true,
  updatedAt: true,
  projects: {
    select: { project: { select: { id: true, name: true } } },
    orderBy: { project: { name: "asc" } },
  },
} satisfies Prisma.WebhookEndpointSelect;

function toStoredEndpoint({
  projects,
  disabledByTokenId,
  disabledByTokenName,
  ...endpoint
}: Prisma.WebhookEndpointGetPayload<{
  select: typeof STORED_ENDPOINT_SELECT;
}>): StoredWebhookEndpoint {
  return {
    ...endpoint,
    disabledByToken:
      disabledByTokenName === null
        ? null
        : { id: disabledByTokenId, name: disabledByTokenName },
    projects: projects.map(({ project }) => project),
  };
}

const ENABLED = {
  disabledAt: null,
  disabledCause: null,
  disabledById: null,
  disabledByTokenId: null,
  disabledByTokenName: null,
  failingSince: null,
  failureEmailSent: false,
} satisfies Prisma.WebhookEndpointUncheckedUpdateInput;

function toStateData(state: WebhookEndpointChanges["state"]) {
  if (state === undefined) return {};
  if (state === "enabled") return ENABLED;
  return {
    disabledAt: state.disabledAt,
    disabledCause: "member",
    disabledById: state.disabledById,
    disabledByTokenId: state.disabledByToken?.id ?? null,
    disabledByTokenName: state.disabledByToken?.name ?? null,
  };
}

/** The production Webhook endpoint store. */
export function prismaWebhookEndpointStore(
  db: typeof prisma = prisma,
): WebhookEndpointStore {
  return {
    async findMemberRole({ organizationId, userId }) {
      const member = await db.member.findFirst({
        where: { organizationId, userId },
        select: { role: true },
      });
      return member?.role ?? null;
    },
    async listEndpoints(organizationId) {
      const endpoints = await db.webhookEndpoint.findMany({
        where: { organizationId },
        orderBy: { createdAt: "asc" },
        select: STORED_ENDPOINT_SELECT,
      });
      return endpoints.map(toStoredEndpoint);
    },
    async listEndpointPage({ organizationId, sort, after, take }) {
      const past = sort.direction === "desc" ? "lt" : "gt";
      const endpoints = await db.webhookEndpoint.findMany({
        where: {
          organizationId,
          // Keyset: ties on the sort value broken by id, so none is skipped.
          ...(after
            ? {
                OR: [
                  { [sort.field]: { [past]: after.value } },
                  { [sort.field]: after.value, id: { [past]: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ [sort.field]: sort.direction }, { id: sort.direction }],
        take,
        select: STORED_ENDPOINT_SELECT,
      });
      return endpoints.map(toStoredEndpoint);
    },
    async findEndpoint(endpointId) {
      const endpoint = await db.webhookEndpoint.findUnique({
        where: { id: endpointId },
        select: STORED_ENDPOINT_SELECT,
      });
      return endpoint ? toStoredEndpoint(endpoint) : null;
    },
    listSigningSecretStates(endpointId) {
      return db.webhookSigningSecret.findMany({
        where: { endpointId },
        select: { id: true, createdAt: true, expiresAt: true },
      });
    },
    async findCurrentSigningSecret(endpointId) {
      const secret = await db.webhookSigningSecret.findFirst({
        where: { endpointId, expiresAt: null },
        orderBy: { createdAt: "desc" },
        select: { secretEncrypted: true },
      });
      return secret?.secretEncrypted ?? null;
    },
    async rotateSigningSecret({
      endpointId,
      replacedId,
      replacedExpiresAt,
      deletedIds,
      secretEncrypted,
      createdAt,
    }) {
      await db.$transaction([
        db.webhookSigningSecret.deleteMany({
          where: { endpointId, id: { in: deletedIds } },
        }),
        ...(replacedId
          ? [
              db.webhookSigningSecret.updateMany({
                where: { endpointId, id: replacedId },
                data: { expiresAt: replacedExpiresAt },
              }),
            ]
          : []),
        db.webhookSigningSecret.create({
          data: { endpointId, secretEncrypted, createdAt },
        }),
      ]);
    },
    async deleteSigningSecrets({ endpointId, secretIds }) {
      await db.webhookSigningSecret.deleteMany({
        where: { endpointId, id: { in: secretIds } },
      });
    },
    countEndpoints(organizationId) {
      return db.webhookEndpoint.count({ where: { organizationId } });
    },
    async findProjectIds({ organizationId, projectIds }) {
      const projects = await db.project.findMany({
        where: { organizationId, id: { in: projectIds } },
        select: { id: true },
      });
      return projects.map((project) => project.id);
    },
    async createEndpoint({ projectIds, secretEncrypted, ...endpoint }) {
      // One nested write, so Prisma runs it in a single transaction.
      const created = await db.webhookEndpoint.create({
        data: {
          ...endpoint,
          projects: {
            create: projectIds.map((projectId) => ({ projectId })),
          },
          signingSecrets: {
            create: { secretEncrypted, createdAt: endpoint.createdAt },
          },
        },
        select: STORED_ENDPOINT_SELECT,
      });
      return toStoredEndpoint(created);
    },
    async updateEndpoint({ endpointId, projectIds, state, ...changes }) {
      // One nested write, so Prisma runs it in a single transaction.
      await db.webhookEndpoint.update({
        where: { id: endpointId },
        data: {
          ...changes,
          ...toStateData(state),
          projects: {
            deleteMany: {},
            create: projectIds.map((projectId) => ({ projectId })),
          },
        },
      });
    },
    async deleteEndpoint(endpointId) {
      // The relations cascade to the coverage, Signing secrets, Deliveries
      // and Attempts.
      await db.webhookEndpoint.delete({ where: { id: endpointId } });
    },
    async disableEndpoint({ endpointId, ...disabled }) {
      await db.webhookEndpoint.update({
        where: { id: endpointId },
        data: disabled,
      });
    },
    async enableEndpoint(endpointId) {
      await db.webhookEndpoint.update({
        where: { id: endpointId },
        data: ENABLED,
      });
    },
  };
}
