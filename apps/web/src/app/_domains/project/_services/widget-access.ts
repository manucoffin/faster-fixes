import {
  isAllowedOrigin,
  readRequestOrigin,
} from "@/app/_domains/project/_helpers/is-allowed-origin";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { isBrowserHeldToken } from "../_helpers/browser-held-token";
import {
  type FindProjectByPublicIdOutput,
  findProjectByPublicId,
} from "./find-project-by-public-id";
import {
  type FindReviewerByTokenOutput,
  findReviewerByToken,
} from "./find-reviewer-by-token";
import { isOriginOpen } from "./is-origin-open";

/**
 * The Project counter a Widget route charges once the caller is known, or
 * `null` for a route that charges none, such as the Screenshot and the
 * automatic Recording, which follow a Feedback already counted.
 */
export type WidgetCounter = "read" | "submit" | null;

/** Why a Widget request is refused, in the order the steps run. */
export type WidgetAccessRefusal =
  | "unknown_project"
  | "origin_not_allowed"
  | "origin_not_open"
  | "invalid_reviewer_token"
  | "rate_limited";

type WidgetProject = NonNullable<FindProjectByPublicIdOutput>;
type WidgetReviewer = NonNullable<FindReviewerByTokenOutput>;

type Refused = { ok: false; refusal: WidgetAccessRefusal };

export type WidgetProjectAccess =
  | { ok: true; project: WidgetProject }
  | Refused;

export type WidgetReviewerAccess =
  | { ok: true; project: WidgetProject; reviewer: WidgetReviewer }
  | Refused;

async function isWithinCounter(projectId: string, counter: WidgetCounter) {
  if (!counter) return true;
  const { allowed } = await checkRateLimit(projectId, counter);
  return allowed;
}

async function findAllowedProject(
  headers: Headers,
): Promise<WidgetProjectAccess> {
  const project = await findProjectByPublicId(headers.get("x-api-key"));
  if (!project) return { ok: false, refusal: "unknown_project" };

  if (!isAllowedOrigin(readRequestOrigin(headers), project)) {
    return { ok: false, refusal: "origin_not_allowed" };
  }

  return { ok: true, project };
}

/**
 * The shared check of a Widget route that takes no Reviewer token, the config:
 * the Project named by `X-API-Key`, the Allowed origins, then the counter.
 */
export async function requireWidgetProject(
  headers: Headers,
  counter: WidgetCounter,
): Promise<WidgetProjectAccess> {
  const access = await findAllowedProject(headers);
  if (!access.ok) return access;

  if (!(await isWithinCounter(access.project.id, counter))) {
    return { ok: false, refusal: "rate_limited" };
  }

  return access;
}

/**
 * The shared check of a Widget route open to a browser without a Reviewer
 * token, the Reviewer creation: the Project, the Allowed origins, then an Open
 * origin matching the request, read on each request so that closing applies
 * to the next one.
 */
export async function requireWidgetOpenOrigin(
  headers: Headers,
): Promise<WidgetProjectAccess> {
  const access = await findAllowedProject(headers);
  if (!access.ok) return access;

  if (!(await isOriginOpen(readRequestOrigin(headers), access.project))) {
    return { ok: false, refusal: "origin_not_open" };
  }

  return access;
}

/**
 * The shared check of every Widget route that needs a Reviewer token: the
 * Project, the Allowed origins, the active Reviewer the `X-Reviewer-Token`
 * header belongs to, then the counter. A browser-held token is accepted on an
 * Open origin only, so closing the origin takes the Widget from the people
 * born there, and reopening it gives it back. Every rule on who may call a
 * Widget route sits here, so that no route can leave one out.
 */
export async function requireWidgetReviewer(
  headers: Headers,
  counter: WidgetCounter,
): Promise<WidgetReviewerAccess> {
  const access = await findAllowedProject(headers);
  if (!access.ok) return access;
  const { project } = access;

  const reviewer = await findReviewerByToken(
    headers.get("x-reviewer-token"),
    project.id,
  );
  if (!reviewer?.isActive) {
    return { ok: false, refusal: "invalid_reviewer_token" };
  }

  if (
    isBrowserHeldToken(reviewer) &&
    !(await isOriginOpen(readRequestOrigin(headers), project))
  ) {
    return { ok: false, refusal: "invalid_reviewer_token" };
  }

  if (!(await isWithinCounter(project.id, counter))) {
    return { ok: false, refusal: "rate_limited" };
  }

  return { ok: true, project, reviewer };
}
