import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";
import crypto from "crypto";
import type { CreateAgentTokenInput } from "./create-agent-token.schema";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export async function createAgentToken(
  {
    organizationId,
    name,
    scopes,
    expiry,
    userId,
  }: CreateAgentTokenInput & { userId: string },
  db: typeof prisma = prisma,
) {
  // The denial needs the loaded membership and its role, so it belongs here.
  const membership = await db.member.findFirst({
    where: {
      organizationId,
      userId,
      role: { in: ["owner", "admin"] },
    },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  // A Reply emails someone outside the Organization, so it is granted on top
  // of `comments:write` only, whatever the transport validated.
  if (scopes.includes("comments:reply") && !scopes.includes("comments:write")) {
    throw new BadRequestError(
      "Replying to comments requires write access to comments.",
    );
  }

  // The prefix lets secret scanners recognise the token; it takes no part in
  // authentication, which matches the hash alone.
  const raw = `ff_api_${crypto.randomBytes(32).toString("hex")}`;
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const lastFour = raw.slice(-4);
  const expiresAt =
    expiry === "never"
      ? null
      : new Date(Date.now() + Number(expiry) * DAY_IN_MS);

  await db.agentToken.create({
    data: {
      name,
      tokenHash: hash,
      tokenLastFour: lastFour,
      organizationId,
      scopes: [...new Set(scopes)],
      createdById: membership.id,
      expiresAt,
    },
  });

  // The raw token is returned once and never stored in clear: only its SHA-256
  // hash and its last four characters are persisted.
  return { rawToken: raw };
}
