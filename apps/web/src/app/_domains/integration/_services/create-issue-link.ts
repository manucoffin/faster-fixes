import { toActivityEntryRow } from "@/app/_domains/feedback";
import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toCitedIssue } from "../_helpers/to-cited-issue";
import type { IssueLinkActor } from "../_helpers/to-issue-link-actor";

/** The row of a new Issue link, per Tracker. */
export type IssueLinkCreate =
  | { tracker: "github"; data: Prisma.FeedbackIssueLinkUncheckedCreateInput }
  | {
      tracker: "linear";
      data: Prisma.FeedbackLinearIssueLinkUncheckedCreateInput;
    }
  | { tracker: "jira"; data: Prisma.FeedbackJiraIssueLinkUncheckedCreateInput }
  | {
      tracker: "trello";
      data: Prisma.FeedbackTrelloIssueLinkUncheckedCreateInput;
    };

/**
 * Stores the Issue link of an Issue a Tracker just created, and its
 * `feedback.issue_link_created` entry in the same transaction.
 */
export async function createIssueLink(
  { link, actor }: { link: IssueLinkCreate; actor: IssueLinkActor },
  db: typeof prisma = prisma,
) {
  const actorName = await readIssueLinkActorName(db, actor);
  const entry = toActivityEntryRow(
    "feedback.issue_link_created",
    toCitedIssue(link),
    actor,
    actorName,
  );

  await db.$transaction(async (tx) => {
    await createIssueLinkRow(tx, link);
    await tx.activityEntry.create({
      data: { feedbackId: link.data.feedbackId, ...entry },
    });
  });
}

async function readIssueLinkActorName(
  db: typeof prisma,
  actor: IssueLinkActor,
) {
  if (actor.kind === "system") return "Faster Fixes";
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { name: true, email: true },
  });
  return user ? user.name || user.email : "Deleted user";
}

function createIssueLinkRow(
  tx: Prisma.TransactionClient,
  link: IssueLinkCreate,
) {
  switch (link.tracker) {
    case "github":
      return tx.feedbackIssueLink.create({ data: link.data });
    case "linear":
      return tx.feedbackLinearIssueLink.create({ data: link.data });
    case "jira":
      return tx.feedbackJiraIssueLink.create({ data: link.data });
    case "trello":
      return tx.feedbackTrelloIssueLink.create({ data: link.data });
  }
}
