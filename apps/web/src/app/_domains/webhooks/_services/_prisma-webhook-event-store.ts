import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import { getPublishedApiComment } from "@/server/api-v2/get-published-api-comment";
import { getPublishedApiFeedback } from "@/server/api-v2/get-published-api-feedback";
import { toWebhookActor } from "../_helpers/to-webhook-actor";
import type { WebhookEventStore } from "./_webhook-event-store";

/** The production Webhook event store. */
export function prismaWebhookEventStore(
  db: typeof prisma = prisma,
): WebhookEventStore {
  return {
    findFeedback(feedbackId) {
      return db.feedback.findUnique({
        where: { id: feedbackId },
        include: {
          reviewer: { select: { name: true } },
          project: { select: { id: true, name: true, organizationId: true } },
          video: { select: { id: true, title: true } },
          screenshot: { select: { key: true } },
          transcript: {
            select: {
              state: true,
              language: true,
              sentences: true,
              firstSentence: true,
            },
          },
        },
      });
    },
    readApiFeedback(input) {
      return getPublishedApiFeedback(input);
    },
    async readApiComment(input) {
      const read = await getPublishedApiComment(input);
      if (!read) return null;
      const { kind, userId, reviewerId, tokenId, name, clientName } =
        read.authorColumns;
      const actor = toWebhookActor({
        actorKind: kind,
        actorUserId: userId,
        actorReviewerId: reviewerId,
        actorTokenId: tokenId,
        actorTracker: null,
        actorName: name,
        actorClientName: clientName,
      });
      // Every author kind of a Comment is an Actor kind.
      return actor && { comment: read.comment, actor };
    },
    async findCreationActor(feedbackId) {
      const entry = await db.activityEntry.findFirst({
        where: { feedbackId, type: "feedback.created" },
        orderBy: { createdAt: "asc" },
        select: {
          actorKind: true,
          actorUserId: true,
          actorReviewerId: true,
          actorTokenId: true,
          actorTracker: true,
          actorName: true,
          actorClientName: true,
        },
      });
      return entry && toWebhookActor(entry);
    },
    async hasWebhookEvent({ feedbackId, type }) {
      const event = await db.webhookEvent.findFirst({
        where: { feedbackId, type },
        select: { id: true },
      });
      return event !== null;
    },
    async listEndpoints(organizationId) {
      const endpoints = await db.webhookEndpoint.findMany({
        where: { organizationId },
        select: {
          id: true,
          eventTypes: true,
          coversAllProjects: true,
          disabledAt: true,
          payloadVersion: true,
          projects: { select: { projectId: true } },
        },
      });
      return endpoints.map(({ projects, ...endpoint }) => ({
        ...endpoint,
        projectIds: projects.map(({ projectId }) => projectId),
      }));
    },
    async createWebhookEvent({ endpointIds, snapshots, ...event }) {
      // One nested write, so Prisma runs it in a single transaction.
      const created = await db.webhookEvent.create({
        data: {
          ...event,
          snapshots: {
            create: snapshots.map(({ payloadVersion, payload }) => ({
              payloadVersion,
              payload: payload as Prisma.InputJsonValue,
            })),
          },
          deliveries: {
            create: endpointIds.map((endpointId) => ({ endpointId })),
          },
        },
        select: { deliveries: { select: { id: true, endpointId: true } } },
      });
      return created.deliveries.map(({ id, endpointId }) => ({
        deliveryId: id,
        endpointId,
      }));
    },
  };
}
