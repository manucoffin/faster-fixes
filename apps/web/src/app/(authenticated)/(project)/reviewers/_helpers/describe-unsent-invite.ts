import type { InviteWithActionOutcome } from "@/app/_domains/project/_services/_invite-with-action";

type UnsentInvite = Extract<InviteWithActionOutcome, { sent: false }>;

/** Why an Invite email the Member asked for did not leave, as one sentence. */
export function describeUnsentInvite(invite: UnsentInvite) {
  if (invite.reason !== "email_ceiling_reached") {
    return `The invite was not sent. ${invite.message}`;
  }
  return invite.resetsAt
    ? `The invite was not sent. Your organization reached its email limit, which resets on ${formatDay(invite.resetsAt)}.`
    : "The invite was not sent. Your organization reached its email limit.";
}

function formatDay(date: Date) {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
