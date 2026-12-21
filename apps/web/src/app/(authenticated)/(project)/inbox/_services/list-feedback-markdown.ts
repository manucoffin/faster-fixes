import { formatFeedbackListAsMarkdown } from "@/app/_domains/feedback/_helpers/format-feedback-markdown";
import { readFeedbackSelection } from "@/app/_domains/feedback/_helpers/read-feedback-selection";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import {
  inboxFeedbackInclude,
  toInboxFeedbackItem,
} from "./_inbox-feedback-projection";
import type { ListFeedbackMarkdownInput } from "./list-feedback-markdown.schema";

/** The Feedback selected on the board as one markdown document, newest first. */
export async function listFeedbackMarkdown(
  {
    projectId,
    feedbackIds,
    userId,
  }: ListFeedbackMarkdownInput & { userId: string },
  db: typeof prisma = prisma,
) {
  const project = await db.project.findUnique({ where: { id: projectId } });

  if (!project) {
    throw new NotFoundError("Project not found.");
  }

  // Membership in the Project's Organization needs the loaded Project, so the
  // denial lives here rather than at the transport edge.
  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const feedback = await db.feedback.findMany({
    where: { id: { in: feedbackIds }, projectId },
    orderBy: { createdAt: "desc" },
    include: inboxFeedbackInclude,
  });
  const items = await Promise.all(feedback.map(toInboxFeedbackItem));

  return formatFeedbackListAsMarkdown(
    items.map((item) => ({
      ...item,
      // An inbox item's description is its title: only a note is quoted as one.
      description: item.titleSource === "note" ? item.description : "",
      recording: item.recording && {
        ...item.recording,
        firstSentence:
          item.titleSource === "firstSentence" ? item.description : null,
      },
      selection: readFeedbackSelection(item),
    })),
  );
}

export type ListFeedbackMarkdownOutput = Awaited<
  ReturnType<typeof listFeedbackMarkdown>
>;
