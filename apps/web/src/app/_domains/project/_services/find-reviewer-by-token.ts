import { prisma } from "@workspace/db";
import crypto from "crypto";

function sha256Hex(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * The active Reviewer the token belongs to in the given Project, or null when
 * the token is absent, unknown or belongs to a deactivated Reviewer. Only a
 * hash of the token is stored, and the stored value is never accepted as a
 * token itself.
 */
export async function findReviewerByToken(
  token: string | null,
  projectId: string,
  db: typeof prisma = prisma,
) {
  if (!token) return null;

  const hash = sha256Hex(token);

  // Tokens issued before the 20261210100000 migration are stored hashed twice,
  // and the links the dashboard handed out for them carry the first hash.
  return db.reviewer.findFirst({
    where: {
      token: { in: [hash, sha256Hex(hash)] },
      projectId,
      isActive: true,
    },
  });
}

export type FindReviewerByTokenOutput = Awaited<
  ReturnType<typeof findReviewerByToken>
>;
