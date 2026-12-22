import {
  rateLimitKey,
  rateLimitMax,
  rateLimitWindowMs,
} from "@/server/rate-limit/check-rate-limit";
import { readRateLimitCounter } from "@/server/rate-limit/read-rate-limit-counter";
import { prisma } from "@workspace/db";

import type { GetOpenFeedbackPauseInput } from "./get-open-feedback-pause.schema";

/**
 * Whether open Feedback of the Project is paused because the hour's open
 * submissions are used up, until when, and whether the caller may manage the
 * Open origins. Shown to every Member; reading it charges no counter. An
 * unknown Project or a non-Member gets no notice rather than an error: it
 * decorates pages and gates nothing.
 */
export async function getOpenFeedbackPause(
  { projectId, userId }: GetOpenFeedbackPauseInput & { userId: string },
  db: Pick<typeof prisma, "project" | "member" | "rateLimit"> = prisma,
  now: Date = new Date(),
): Promise<
  { paused: false } | { paused: true; resumesAt: Date; canManage: boolean }
> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { organizationId: true },
  });
  if (!project) return { paused: false };

  const membership = await db.member.findFirst({
    where: { organizationId: project.organizationId, userId },
    select: { role: true },
  });
  if (!membership) return { paused: false };

  const row = await db.rateLimit.findUnique({
    where: { key: rateLimitKey(projectId, "open:submit") },
    select: { count: true, lastRequest: true },
  });
  const counter = readRateLimitCounter(
    row ?? undefined,
    rateLimitMax("open:submit"),
    rateLimitWindowMs("open:submit"),
    now,
  );
  if (counter.limit === null || counter.used < counter.limit) {
    return { paused: false };
  }
  if (!counter.resetsAt) return { paused: false };

  return {
    paused: true,
    resumesAt: counter.resetsAt,
    canManage: membership.role === "owner" || membership.role === "admin",
  };
}

export type GetOpenFeedbackPauseOutput = Awaited<
  ReturnType<typeof getOpenFeedbackPause>
>;
