import { prisma } from "@workspace/db";
import { createHash } from "node:crypto";

import { isWellFormedBrowserSecret } from "../_helpers/browser-held-token";
import { CreateOpenOriginReviewerSchema } from "./create-open-origin-reviewer.schema";
import { findReviewerByToken } from "./find-reviewer-by-token";

type CreateOpenOriginReviewerRequest = {
  projectId: string;
  /** The secret the browser made, as sent. */
  secret: string | null;
  /** The request body, as sent. */
  body: unknown;
  /**
   * Charges the creation to its limits once the request is known to create a
   * Reviewer, so a secret already known costs nothing. `false` refuses it.
   */
  chargeCreation: () => Promise<boolean>;
};

/** Why a creation is refused, in the order the checks run. */
export type OpenOriginReviewerRefusal =
  | "reviewer_deactivated"
  | "invalid_secret"
  | "invalid_name"
  | "rate_limited";

type Created = {
  ok: true;
  created: boolean;
  reviewer: { id: string; name: string };
};

type Refused = { ok: false; refusal: OpenOriginReviewerRefusal };

/**
 * Creates the Reviewer of a browser on an Open origin from the secret it made
 * and the name given, once the caller has checked the origin is open. Only
 * the hash of the secret is stored, never the encrypted copy of ADR-0040, so
 * the Reviewer has no Reviewer link until "New link". A secret already known
 * in the Project, sent again or by a racing request, gets its Reviewer back
 * unchanged; the secret of a deactivated Reviewer, or of another Project's
 * Reviewer, is refused. Names are not unique.
 */
export async function createOpenOriginReviewer(
  { projectId, secret, body, chargeCreation }: CreateOpenOriginReviewerRequest,
  db: typeof prisma = prisma,
): Promise<Created | Refused> {
  const known = await findReviewerByToken(secret, projectId, db);
  if (known) return heldBy(known);

  if (!secret || !isWellFormedBrowserSecret(secret)) {
    return { ok: false, refusal: "invalid_secret" };
  }

  const parsed = CreateOpenOriginReviewerSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, refusal: "invalid_name" };
  }

  if (!(await chargeCreation())) {
    return { ok: false, refusal: "rate_limited" };
  }

  try {
    const reviewer = await db.reviewer.create({
      data: {
        projectId,
        name: parsed.data.name,
        token: createHash("sha256").update(secret).digest("hex"),
        createdVia: "open_origin",
      },
      select: { id: true, name: true },
    });
    return { ok: true, created: true, reviewer };
  } catch (error) {
    // Two requests with one secret raced: whoever lost reads the winner's row.
    const winner = await findReviewerByToken(secret, projectId, db);
    if (winner) return heldBy(winner);
    // The token column is unique across Projects: this secret is another
    // Project's token, and the browser is to make a new one.
    if (isUniqueViolation(error)) {
      return { ok: false, refusal: "invalid_secret" };
    }
    throw error;
  }
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function heldBy(reviewer: {
  id: string;
  name: string;
  isActive: boolean;
}): Created | Refused {
  if (!reviewer.isActive) return { ok: false, refusal: "reviewer_deactivated" };
  return {
    ok: true,
    created: false,
    reviewer: { id: reviewer.id, name: reviewer.name },
  };
}
