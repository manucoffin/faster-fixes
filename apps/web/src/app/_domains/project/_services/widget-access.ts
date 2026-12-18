import {
  isAllowedOrigin,
  readRequestOrigin,
} from "@/app/_domains/project/_helpers/is-allowed-origin";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { isBrowserHeldToken } from "../_helpers/browser-held-token";
import { chargeOpenOriginCounter } from "./charge-open-origin-counter";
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
 * automatic Recording, which follow a Feedback already counted. A visitor and
 * a browser-held token charge the Open origin's counters in its place, so
 * that spam never blocks invited Reviewers.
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

/** The list's caller: a Reviewer, or a visitor of an Open origin (`null`). */
export type WidgetReaderAccess =
  | { ok: true; project: WidgetProject; reviewer: WidgetReviewer | null }
  | Refused;

/**
 * What the Reviewer token sent to the config says: `accepted` where a Widget
 * route would accept it, `deactivated` for a deactivated Reviewer, `unknown`
 * for anything else, no token, a token another Project or nobody holds, and a
 * browser-held token off an Open origin included.
 */
export type WidgetReviewerState = "accepted" | "deactivated" | "unknown";

export type WidgetCaller = {
  openOrigin: boolean;
  reviewer: WidgetReviewerState;
};

export type WidgetCallerAccess =
  | { ok: true; project: WidgetProject; caller: WidgetCaller }
  | Refused;

/** Whose counters a request charges: an invited Reviewer's, or an Open origin's. */
type CounterOwner = "invited" | "open";

async function isWithinCounter(
  headers: Headers,
  projectId: string,
  counter: WidgetCounter,
  owner: CounterOwner,
) {
  if (!counter) return true;
  if (owner === "open") {
    return chargeOpenOriginCounter(counter, { headers, projectId });
  }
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
 * The Project a visitor's page may show the Widget for: the one `publicId`
 * names, when `url` is on one of its Open origins. `null` for every other
 * case, an unknown Project, a foreign or closed origin, a suspended list and
 * a disabled Widget alike, so that the answer tells nothing more. No counter
 * is charged, and a Project with nothing open costs no read past its own.
 */
export async function findWidgetVisitorProject(
  publicId: string | null,
  url: string | null,
): Promise<WidgetProject | null> {
  const project = await findProjectByPublicId(publicId);
  if (!project) return null;
  if (!isAllowedOrigin(url, project)) return null;
  if (!(await isOriginOpen(url, project))) return null;
  return project;
}

/**
 * The shared check of the config, which takes no Reviewer token and tells
 * who its caller is on its origin: whether the origin is open, and what the
 * `X-Reviewer-Token` header sent is worth there, by the rules of
 * `requireWidgetReviewer`. Then the read is charged: an invited Reviewer's
 * counter for a token somebody handed out or a caller off an Open origin, the
 * Open origin's for anyone else on one.
 */
export async function requireWidgetCaller(
  headers: Headers,
): Promise<WidgetCallerAccess> {
  const access = await findAllowedProject(headers);
  if (!access.ok) return access;
  const { project } = access;

  const [openOrigin, reviewer] = await Promise.all([
    isOriginOpen(readRequestOrigin(headers), project),
    findReviewerByToken(headers.get("x-reviewer-token"), project.id),
  ]);
  const state = readReviewerState(reviewer, openOrigin);
  const handedOut =
    state === "accepted" && reviewer !== null && !isBrowserHeldToken(reviewer);
  const owner: CounterOwner = openOrigin && !handedOut ? "open" : "invited";

  if (!(await isWithinCounter(headers, project.id, "read", owner))) {
    return { ok: false, refusal: "rate_limited" };
  }

  return { ok: true, project, caller: { openOrigin, reviewer: state } };
}

function readReviewerState(
  reviewer: WidgetReviewer | null,
  openOrigin: boolean,
): WidgetReviewerState {
  if (!reviewer) return "unknown";
  if (!reviewer.isActive) return "deactivated";
  if (isBrowserHeldToken(reviewer) && !openOrigin) return "unknown";
  return "accepted";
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

  const owner = isBrowserHeldToken(reviewer) ? "open" : "invited";
  if (!(await isWithinCounter(headers, project.id, counter, owner))) {
    return { ok: false, refusal: "rate_limited" };
  }

  return { ok: true, project, reviewer };
}

/**
 * The shared check of the list of Feedback, the one Widget route a visitor
 * reads: with a Reviewer token, `requireWidgetReviewer`; without one, an Open
 * origin, where the caller is a visitor, or the refusal a missing token always
 * had. A token that is sent and not accepted is refused, never read as a
 * visitor.
 */
export async function requireWidgetReader(
  headers: Headers,
  counter: WidgetCounter,
): Promise<WidgetReaderAccess> {
  if (headers.get("x-reviewer-token")) {
    return requireWidgetReviewer(headers, counter);
  }

  const access = await findAllowedProject(headers);
  if (!access.ok) return access;
  const { project } = access;

  if (!(await isOriginOpen(readRequestOrigin(headers), project))) {
    return { ok: false, refusal: "invalid_reviewer_token" };
  }

  if (!(await isWithinCounter(headers, project.id, counter, "open"))) {
    return { ok: false, refusal: "rate_limited" };
  }

  return { ok: true, project, reviewer: null };
}
