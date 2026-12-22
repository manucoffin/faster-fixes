import { areReviewerEmailsStopped } from "@/app/_domains/project";

/**
 * The "Replies by email" card of the Feedback page and the Share link page,
 * computed on the server for the calling Reviewer only.
 * - `asked`: no address, none awaiting.
 * - `waiting`: no address, one awaiting confirmation.
 * - `confirmed`: an address that did not use the Stop link.
 * - `changed`: an address, and another one awaiting confirmation.
 * - `stopped`: the address used the Stop link.
 */
export type ReviewerEmailCard = {
  state: "asked" | "waiting" | "confirmed" | "changed" | "stopped";
  email: string | null;
  pendingEmail: string | null;
  /** The address was set by a Member or an API caller, not confirmed by the Reviewer. */
  addedByOrganization: boolean;
  /** Whether the Project emails Reviewers at all: one of its two switches is on. */
  sendsEmails: boolean;
};

type ReviewerEmailCardInput = {
  reviewer: {
    email: string | null;
    pendingEmail: string | null;
    emailConfirmedAt: Date | null;
    stoppedEmailFingerprints: string[];
  };
  project: {
    notifyReviewerOnReply: boolean;
    notifyReviewerOnResolved: boolean;
  };
};

export function buildReviewerEmailCard({
  reviewer,
  project,
}: ReviewerEmailCardInput): ReviewerEmailCard {
  return {
    state: toCardState(reviewer),
    email: reviewer.email,
    pendingEmail: reviewer.pendingEmail,
    addedByOrganization:
      reviewer.email !== null && reviewer.emailConfirmedAt === null,
    sendsEmails:
      project.notifyReviewerOnReply || project.notifyReviewerOnResolved,
  };
}

function toCardState(
  reviewer: ReviewerEmailCardInput["reviewer"],
): ReviewerEmailCard["state"] {
  if (reviewer.email === null) {
    return reviewer.pendingEmail === null ? "asked" : "waiting";
  }
  if (areReviewerEmailsStopped(reviewer)) return "stopped";
  return reviewer.pendingEmail === null ? "confirmed" : "changed";
}
