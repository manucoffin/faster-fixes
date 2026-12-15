import {
  BadRequestError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";

// The refusals of an Invite email, each with its stable code. The Admin API
// maps the first three to 400 and the two time-based ones to 429.

/** `reviewer_inactive`: the Reviewer is deactivated. */
export class ReviewerInactiveError extends BadRequestError {
  readonly reason = "reviewer_inactive" as const;

  constructor() {
    super(
      "This reviewer is deactivated. Restore them before sending an invite.",
    );
  }
}

/** `reviewer_has_no_email`: the Reviewer has no address to send to. */
export class ReviewerHasNoEmailError extends BadRequestError {
  readonly reason = "reviewer_has_no_email" as const;

  constructor() {
    super("This reviewer has no email address. Add one to send an invite.");
  }
}

/** `reviewer_emails_stopped`: the Reviewer's address used the Stop link. */
export class ReviewerEmailsStoppedError extends BadRequestError {
  readonly reason = "reviewer_emails_stopped" as const;

  constructor() {
    super(
      "This reviewer stopped the emails from this project. Share their link another way.",
    );
  }
}

/**
 * `invite_recently_sent`: the same link went out to this Reviewer less than
 * 24 hours ago. Carries when a resend becomes possible.
 */
export class InviteRecentlySentError extends PreconditionFailedError {
  readonly reason = "invite_recently_sent" as const;

  readonly retryAt: Date;

  constructor(retryAt: Date) {
    super(
      `An invite was sent to this reviewer less than 24 hours ago. You can resend it after ${formatUtc(retryAt)}.`,
    );
    this.retryAt = retryAt;
  }
}

/**
 * `invite_email_ceiling_reached`: the Organization sent all the Invite emails
 * its Plan allows in 24 hours. Carries when the window resets.
 */
export class InviteEmailCeilingReachedError extends PreconditionFailedError {
  readonly reason = "invite_email_ceiling_reached" as const;

  readonly resetsAt: Date;

  constructor(resetsAt: Date) {
    super(
      `Your organization reached its daily limit of invite emails. You can send more after ${formatUtc(resetsAt)}.`,
    );
    this.resetsAt = resetsAt;
  }
}

// The message reaches a browser whose time zone the server does not know.
function formatUtc(date: Date) {
  return `${date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  })} UTC`;
}
