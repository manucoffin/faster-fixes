import type { ReviewerWriter } from "./_reviewer-writer";
import {
  requestReviewerInvite,
  type RequestReviewerInviteDeps,
} from "./request-reviewer-invite";
import {
  InviteEmailCeilingReachedError,
  InviteRecentlySentError,
  ReviewerEmailsStoppedError,
  ReviewerHasNoEmailError,
  ReviewerInactiveError,
} from "../_helpers/reviewer-invite-errors";
import { ReviewerLinkUnavailableError } from "../_helpers/reviewer-link-unavailable-error";

const INVITE_REFUSALS = [
  ReviewerInactiveError,
  ReviewerHasNoEmailError,
  ReviewerEmailsStoppedError,
  ReviewerLinkUnavailableError,
  InviteRecentlySentError,
  InviteEmailCeilingReachedError,
] as const;

type InviteRefusal = InstanceType<(typeof INVITE_REFUSALS)[number]>;

/**
 * Sends the Invite email that goes with a creation or a "New link", once the
 * action is written. The action has happened whatever the email does, so a
 * refusal of the invite becomes part of the result instead of an error.
 */
export async function requestInviteWithAction(
  reviewerId: string,
  writer: ReviewerWriter,
  deps: RequestReviewerInviteDeps,
) {
  try {
    return await requestReviewerInvite({ reviewerId, ...writer }, deps);
  } catch (error) {
    if (!isInviteRefusal(error)) throw error;
    return {
      sent: false,
      reason: error.reason,
      message: error.message,
      resetsAt: retryAtOf(error),
    } as const;
  }
}

/** When the time-based refusals lift; `null` for the others. */
function retryAtOf(error: InviteRefusal) {
  if (error instanceof InviteEmailCeilingReachedError) return error.resetsAt;
  if (error instanceof InviteRecentlySentError) return error.retryAt;
  return null;
}

function isInviteRefusal(error: unknown): error is InviteRefusal {
  return INVITE_REFUSALS.some((refusal) => error instanceof refusal);
}

export type InviteWithActionOutcome = Awaited<
  ReturnType<typeof requestInviteWithAction>
>;
