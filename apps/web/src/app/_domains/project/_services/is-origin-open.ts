import { getOpenOriginsCeiling } from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

import {
  isOnOpenOrigin,
  type OpenOriginsProject,
} from "../_helpers/is-allowed-origin";

type OpenOriginProject = OpenOriginsProject & {
  organizationId: string;
  widgetConfig: { enabled: boolean } | null;
};

/**
 * Whether anyone may give Feedback without a Reviewer token from `url`: the
 * Widget is enabled, the URL is on an Allowed origin, an Open origin matches
 * its host, and the Plan includes Open origins. The Plan is read last, only
 * when the rest holds, so a Project with nothing open costs no Plan read.
 */
export async function isOriginOpen(
  url: string | null,
  project: OpenOriginProject,
  db: typeof prisma = prisma,
): Promise<boolean> {
  // A Project with no widget config row counts as enabled.
  if (project.widgetConfig?.enabled === false) return false;
  if (!isOnOpenOrigin(url, project)) return false;

  const ceiling = await getOpenOriginsCeiling(project.organizationId, db);
  return ceiling !== 0;
}

export type IsOriginOpenOutput = Awaited<ReturnType<typeof isOriginOpen>>;
