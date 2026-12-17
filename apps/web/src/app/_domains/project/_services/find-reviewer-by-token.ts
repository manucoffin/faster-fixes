import { prisma } from "@workspace/db";
import crypto from "crypto";

function sha256Hex(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * The Reviewer the token belongs to in the given Project, active or not, or
 * null when the token is absent or unknown. The caller decides what a
 * deactivated Reviewer may do. Only a hash of the token is stored, and the
 * stored value is never accepted as a token itself.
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
    },
  });
}

export type FindReviewerByTokenOutput = Awaited<
  ReturnType<typeof findReviewerByToken>
>;
