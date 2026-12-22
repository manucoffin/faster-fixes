import type { Prisma } from "@workspace/db/types";

/**
 * The row a Project read needs, shared by the list and the single read. The
 * legacy per-Project key and the Project links are left out on purpose.
 */
export const projectReadSelect = {
  id: true,
  publicId: true,
  name: true,
  domain: true,
  extraOrigins: true,
  openOrigins: true,
  sharedReview: true,
  notifyReviewerOnReply: true,
  notifyReviewerOnResolved: true,
  createdAt: true,
  updatedAt: true,
  widgetConfig: { select: { enabled: true } },
} satisfies Prisma.ProjectSelect;

type ProjectReadRow = Prisma.ProjectGetPayload<{
  select: typeof projectReadSelect;
}>;

/** A Project as the API hands it out, with its Widget switch resolved. */
export function toProjectRead({ widgetConfig, ...project }: ProjectReadRow) {
  // No stored Widget setting means the Widget is on, as the Widget itself reads it.
  return { ...project, widgetEnabled: widgetConfig?.enabled ?? true };
}

export type ProjectRead = ReturnType<typeof toProjectRead>;
