import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackStatusChangedEvent,
  reviewerNotificationRequestedEvent,
} from "@/server/inngest/events";
import { prisma } from "@workspace/db";
import {
  FeedbackStatusEnum,
  readFixedActorName,
  toActivityEntryRow,
  toAwaitingReplyOnStatusChange,
  toResolutionNoticeOnStatusChange,
} from "@/app/_domains/feedback";
import type { Prisma } from "@workspace/db/types";
import type {
  IssueLinkUpdate,
  MirroredIssueLink,
  StatusActor,
  StatusConvergence,
  WrittenStatus,
} from "./update-status";
import { toStatusChangedEntries } from "../_helpers/to-status-changed-entries";
import { hasIntegrationInPlan } from "./has-integration-in-plan";
import {
  type IssueLinkIdentity,
  toCitedIssue,
} from "../_helpers/to-cited-issue";

/**
 * The production dependencies of Status convergence: Prisma and Inngest.
 * `awaitEvents` is for Inngest functions, whose send must finish before they
 * return and whose retries cover a failed send.
 */
export function prismaStatusConvergence(
  db: typeof prisma = prisma,
  { awaitEvents = false }: { awaitEvents?: boolean } = {},
): StatusConvergence {
  return {
    store: {
      writeStatuses({
        feedbackIds,
        status,
        from,
        issueLink,
        actor,
        announceResolution,
      }) {
        return db.$transaction(async (tx) => {
          const current = await tx.feedback.findMany({
            where: {
              id: { in: feedbackIds },
              ...(from && { status: { in: from } }),
            },
            select: { id: true, status: true },
          });

          // One write per Status read, each guarded on it: a Feedback whose
          // Status moved since the read is skipped, so the previous Status
          // reported for every Feedback written is the one it overwrote.
          const idsByStatus = new Map<string, string[]>();
          for (const row of current) {
            idsByStatus.set(row.status, [
              ...(idsByStatus.get(row.status) ?? []),
              row.id,
            ]);
          }

          const written: WrittenStatus[] = [];
          const now = new Date();
          // Read once, before the writes, and only when one may happen.
          const actorName =
            current.length > 0 ? await readStatusActorName(tx, actor) : "";
          for (const [previous, previousIds] of idsByStatus) {
            const previousStatus = FeedbackStatusEnum.parse(previous);
            const ids = await tx.feedback.updateManyAndReturn({
              where: {
                id: { in: previousIds },
                status: { in: [previousStatus] },
              },
              // Resolving or archiving ends Awaiting reply, and resolving marks
              // the resolution notice, in the same write, a Tracker sync
              // included.
              data: {
                status,
                ...toAwaitingReplyOnStatusChange(previousStatus, status, now),
                ...toResolutionNoticeOnStatusChange(
                  previousStatus,
                  status,
                  announceResolution,
                ),
              },
              select: { id: true, reviewerId: true },
            });
            written.push(
              ...ids.map(({ id, reviewerId }) => ({
                id,
                previousStatus,
                reviewerId,
                actorName,
              })),
            );
          }

          const entries = toStatusChangedEntries(written, status);
          if (entries.length > 0) {
            await tx.activityEntry.createMany({
              data: entries.map(({ feedbackId, type, data }) => ({
                feedbackId,
                ...toActivityEntryRow(type, data, actor, actorName),
              })),
            });
          }

          if (issueLink) await updateIssueLink(tx, issueLink);

          return written;
        });
      },
      findIssueLink(reference) {
        switch (reference.tracker) {
          case "jira":
            // Scoped to the Installation the delivery token identified, so a
            // payload naming an issue id of another tenant finds no link.
            return findJiraIssueLink(db, {
              issueId: reference.issueId,
              projectJiraLink: {
                jiraInstallationId: reference.installationId,
              },
            });
          case "github":
            return findGitHubIssueLink(db, {
              issueNumber: reference.issueNumber,
              projectGitHubLink: { repoFullName: reference.repoFullName },
            });
          case "linear":
            // Scoped to the Installation the signed delivery named, as Jira's is.
            return findLinearIssueLink(db, {
              issueId: reference.issueId,
              projectLinearLink: {
                linearInstallationId: reference.installationId,
              },
            });
          case "trello":
            // Scoped to the link whose webhook delivered it, so a payload
            // naming a card of another tenant finds no Issue link.
            return findTrelloIssueLink(db, {
              cardId: reference.cardId,
              projectTrelloLinkId: reference.projectTrelloLinkId,
            });
        }
      },
      findFeedbackIssueLink({ tracker, feedbackId }) {
        const where = { feedbackId };
        switch (tracker) {
          case "jira":
            return findJiraIssueLink(db, where);
          case "github":
            return findGitHubIssueLink(db, where);
          case "linear":
            return findLinearIssueLink(db, where);
          case "trello":
            return findTrelloIssueLink(db, where);
        }
      },
      async recordConvergence(update) {
        await updateIssueLink(db, update);
      },
      async refreshIssueState(refresh) {
        const where = { id: refresh.id };
        switch (refresh.tracker) {
          case "jira":
            await db.feedbackJiraIssueLink.update({
              where,
              data: refresh.issueState,
            });
            return;
          case "github":
            await db.feedbackIssueLink.update({
              where,
              data: refresh.issueState,
            });
            return;
          case "linear":
            await db.feedbackLinearIssueLink.update({
              where,
              data: refresh.issueState,
            });
            return;
          case "trello":
            await db.feedbackTrelloIssueLink.update({
              where,
              data: refresh.issueState,
            });
            return;
        }
      },
      detachIssueLink({ tracker, id }) {
        // The Tracker confirmed the Issue is gone, so it is the Actor.
        return db.$transaction(async (tx) => {
          const removed = await deleteIssueLinkRow(tx, { tracker, id });
          const actor = { kind: "tracker" as const, tracker };
          await tx.activityEntry.create({
            data: {
              feedbackId: removed.data.feedbackId,
              ...toActivityEntryRow(
                "feedback.issue_link_removed",
                toCitedIssue(removed),
                actor,
                readFixedActorName(actor),
              ),
            },
          });
        });
      },
    },
    async hasTrackerInPlan({ tracker, feedbackId }) {
      const feedback = await db.feedback.findUnique({
        where: { id: feedbackId },
        select: { project: { select: { organizationId: true } } },
      });
      // Deleted since its Issue link was read: nothing is left to mirror.
      if (!feedback) return false;

      return hasIntegrationInPlan(feedback.project.organizationId, tracker, db);
    },
    async sendEvents(events) {
      // One event per Feedback so each Tracker sync gets its own retries.
      const sent = inngest.send(
        events.map((data) => buildEvent(feedbackStatusChangedEvent, data)),
      );
      if (awaitEvents) {
        await sent;
        return;
      }
      // Fire-and-forget: a failed send never fails a User's Status change.
      sent.catch(() => {});
    },
    async requestReviewerNotifications(requests) {
      const sent = inngest.send(
        requests.map((data) =>
          buildEvent(reviewerNotificationRequestedEvent, data),
        ),
      );
      if (awaitEvents) {
        await sent;
        return;
      }
      // A lost event never fails the Status change: the mark stays pending
      // for a later window of the Reviewer's Feedback to claim.
      sent.catch(() => {});
    },
  };
}

/** The display name an Activity entry keeps a copy of. */
async function readStatusActorName(
  tx: Prisma.TransactionClient,
  actor: StatusActor,
) {
  switch (actor.kind) {
    case "user": {
      const user = await tx.user.findUnique({
        where: { id: actor.userId },
        select: { name: true },
      });
      return user?.name ?? "Deleted user";
    }
    case "api": {
      const token = await tx.agentToken.findUnique({
        where: { id: actor.apiTokenId },
        select: { name: true },
      });
      return token?.name ?? "Deleted token";
    }
    case "tracker":
      return readFixedActorName(actor);
  }
}

const parseMirroredStatus = FeedbackStatusEnum.nullable().catch(null).parse;

async function findJiraIssueLink(
  db: typeof prisma,
  where: Prisma.FeedbackJiraIssueLinkWhereInput,
): Promise<MirroredIssueLink<"jira"> | null> {
  const link = await db.feedbackJiraIssueLink.findFirst({
    where,
    select: {
      id: true,
      feedbackId: true,
      mirroredStatus: true,
      issueStatusCategory: true,
      feedback: { select: { status: true } },
    },
  });
  if (!link) return null;

  return {
    tracker: "jira",
    id: link.id,
    feedbackId: link.feedbackId,
    feedbackStatus: FeedbackStatusEnum.parse(link.feedback.status),
    mirroredStatus: parseMirroredStatus(link.mirroredStatus),
    issueState: { issueStatusCategory: link.issueStatusCategory },
  };
}

async function findGitHubIssueLink(
  db: typeof prisma,
  where: Prisma.FeedbackIssueLinkWhereInput,
): Promise<MirroredIssueLink<"github"> | null> {
  const link = await db.feedbackIssueLink.findFirst({
    where,
    select: {
      id: true,
      feedbackId: true,
      mirroredStatus: true,
      issueState: true,
      feedback: { select: { status: true } },
    },
  });
  if (!link) return null;

  return {
    tracker: "github",
    id: link.id,
    feedbackId: link.feedbackId,
    feedbackStatus: FeedbackStatusEnum.parse(link.feedback.status),
    mirroredStatus: parseMirroredStatus(link.mirroredStatus),
    issueState: {
      issueState: link.issueState === "closed" ? "closed" : "open",
    },
  };
}

async function findLinearIssueLink(
  db: typeof prisma,
  where: Prisma.FeedbackLinearIssueLinkWhereInput,
): Promise<MirroredIssueLink<"linear"> | null> {
  const link = await db.feedbackLinearIssueLink.findFirst({
    where,
    select: {
      id: true,
      feedbackId: true,
      mirroredStatus: true,
      issueStateId: true,
      issueStateType: true,
      feedback: { select: { status: true } },
    },
  });
  if (!link) return null;

  return {
    tracker: "linear",
    id: link.id,
    feedbackId: link.feedbackId,
    feedbackStatus: FeedbackStatusEnum.parse(link.feedback.status),
    mirroredStatus: parseMirroredStatus(link.mirroredStatus),
    issueState: {
      issueStateId: link.issueStateId,
      issueStateType: link.issueStateType,
    },
  };
}

async function findTrelloIssueLink(
  db: typeof prisma,
  where: Prisma.FeedbackTrelloIssueLinkWhereInput,
): Promise<MirroredIssueLink<"trello"> | null> {
  const link = await db.feedbackTrelloIssueLink.findFirst({
    where,
    select: {
      id: true,
      feedbackId: true,
      mirroredStatus: true,
      listId: true,
      archived: true,
      feedback: { select: { status: true } },
    },
  });
  if (!link) return null;

  return {
    tracker: "trello",
    id: link.id,
    feedbackId: link.feedbackId,
    feedbackStatus: FeedbackStatusEnum.parse(link.feedback.status),
    mirroredStatus: parseMirroredStatus(link.mirroredStatus),
    issueState: { listId: link.listId, archived: link.archived },
  };
}

function updateIssueLink(
  db: Prisma.TransactionClient,
  { tracker, id, data }: IssueLinkUpdate,
) {
  switch (tracker) {
    case "github":
      return db.feedbackIssueLink.update({ where: { id }, data });
    case "linear":
      return db.feedbackLinearIssueLink.update({ where: { id }, data });
    case "jira":
      return db.feedbackJiraIssueLink.update({ where: { id }, data });
    case "trello":
      return db.feedbackTrelloIssueLink.update({ where: { id }, data });
  }
}

/** Deletes an Issue link and answers which Issue it pointed to. */
async function deleteIssueLinkRow(
  tx: Prisma.TransactionClient,
  { tracker, id }: Pick<MirroredIssueLink, "tracker" | "id">,
): Promise<IssueLinkIdentity & { data: { feedbackId: string } }> {
  const where = { id };
  switch (tracker) {
    case "github":
      return {
        tracker,
        data: await tx.feedbackIssueLink.delete({
          where,
          select: { feedbackId: true, issueNumber: true, issueUrl: true },
        }),
      };
    case "linear":
      return {
        tracker,
        data: await tx.feedbackLinearIssueLink.delete({
          where,
          select: { feedbackId: true, issueIdentifier: true, issueUrl: true },
        }),
      };
    case "jira":
      return {
        tracker,
        data: await tx.feedbackJiraIssueLink.delete({
          where,
          select: { feedbackId: true, issueKey: true, issueUrl: true },
        }),
      };
    case "trello":
      return {
        tracker,
        data: await tx.feedbackTrelloIssueLink.delete({
          where,
          select: { feedbackId: true, cardShortLink: true, cardUrl: true },
        }),
      };
  }
}
