import {
  InviteEmailCeilingReachedError,
  InviteRecentlySentError,
  ReviewerEmailsStoppedError,
  ReviewerEmailTakenError,
  ReviewerHasNoEmailError,
  ReviewerHasNoLinkError,
  ReviewerInactiveError,
  ReviewerLinkUnavailableError,
  ReviewerNotEditableError,
} from "@/app/_domains/project";

import { ProblemError } from "../problem-error";

/**
 * The one place the refusals of the Reviewer services become a status and a
 * code (ADR-0012), shared by every Reviewer operation. Anything else is
 * rethrown for the app's error handler.
 */
export function rethrowReviewerRefusal(
  error: unknown,
  now: Date = new Date(),
): never {
  if (error instanceof ReviewerEmailTakenError) {
    const { id, name, isActive } = error.existingReviewer;
    throw new ProblemError({
      status: 409,
      code: error.reason,
      detail: isActive
        ? "Another Reviewer of this Project uses this email address. Use that Reviewer, named in `reviewer`."
        : "Another Reviewer of this Project uses this email address and is deactivated. Restore that Reviewer, named in `reviewer`, with `updateReviewer`.",
      extensions: { reviewer: { id, name, active: isActive } },
    });
  }

  if (error instanceof ReviewerNotEditableError) {
    throw new ProblemError({
      status: 400,
      code: error.reason,
      detail:
        "The name of a `video` or `import` Reviewer cannot be changed, and no `email` can be set for them. The address of a `video` Reviewer can be removed with `email: null`.",
      errors: error.fields.map((field) => ({
        pointer: `#/${field}`,
        code: error.reason,
        detail: `\`${field}\` cannot be changed on this Reviewer.`,
      })),
    });
  }

  if (
    error instanceof ReviewerHasNoLinkError ||
    error instanceof ReviewerInactiveError ||
    error instanceof ReviewerHasNoEmailError ||
    error instanceof ReviewerEmailsStoppedError ||
    error instanceof ReviewerLinkUnavailableError
  ) {
    throw new ProblemError({
      status: 400,
      code: error.reason,
      detail: BAD_REQUEST_DETAIL[error.reason],
    });
  }

  if (error instanceof InviteRecentlySentError) {
    throw tooManyInvites(
      error.reason,
      error.retryAt,
      now,
      `The same link was sent to this Reviewer less than 24 hours ago. It can be sent again at ${error.retryAt.toISOString()}.`,
    );
  }

  if (error instanceof InviteEmailCeilingReachedError) {
    throw tooManyInvites(
      error.reason,
      error.resetsAt,
      now,
      `The Organization has sent every Invite email its Plan allows in 24 hours. The ceiling resets at ${error.resetsAt.toISOString()}.`,
    );
  }

  throw error;
}

// The service messages speak to a Member in the dashboard; these name the
// API's own terms.
const BAD_REQUEST_DETAIL = {
  reviewer_has_no_link:
    "A `video` or `import` Reviewer has no Reviewer link to replace or send.",
  reviewer_inactive:
    "The Reviewer is deactivated. Restore them with `active: true` before sending an invite.",
  reviewer_has_no_email:
    "The Reviewer has no email address. Set `email` before sending an invite.",
  reviewer_emails_stopped:
    "The Reviewer's address used the Stop link, so no email reaches it. Share the link another way.",
  reviewer_link_unavailable:
    "The Reviewer link cannot be rebuilt. Issue a new link to send one.",
} as const;

function tooManyInvites(
  code: string,
  retryAt: Date,
  now: Date,
  detail: string,
) {
  const retryAfter = Math.max(
    1,
    Math.ceil((retryAt.getTime() - now.getTime()) / 1000),
  );
  return new ProblemError({
    status: 429,
    code,
    detail,
    extensions: { retry_after: retryAfter },
    headers: { "Retry-After": String(retryAfter) },
  });
}
