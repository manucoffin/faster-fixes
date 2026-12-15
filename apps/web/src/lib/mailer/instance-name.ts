const DEFAULT_INSTANCE_NAME = "Faster Fixes";

/** The name the instance signs its emails with, set by a self-hosted operator. */
export function getInstanceName(): string {
  const configured = cleanDisplayNamePart(process.env.INSTANCE_NAME ?? "");
  return configured === "" ? DEFAULT_INSTANCE_NAME : configured;
}

/**
 * The display name of an email sent to a Reviewer on behalf of an
 * Organization: "<Organization> via <instance name>".
 */
export function buildReviewerSenderName(organizationName: string): string {
  const organization = cleanDisplayNamePart(organizationName);
  const instance = getInstanceName();
  return organization === "" ? instance : `${organization} via ${instance}`;
}

/**
 * The From header of an email sent to a Reviewer: the display name, quoted,
 * in front of the instance's no-reply address.
 */
export function formatReviewerSender(
  organizationName: string,
  noReplyEmail: string,
): string {
  return formatSender(buildReviewerSenderName(organizationName), noReplyEmail);
}

/**
 * The From header of an email the instance sends in its own name: its plain
 * name, quoted, in front of the no-reply address.
 */
export function formatInstanceSender(noReplyEmail: string): string {
  return formatSender(getInstanceName(), noReplyEmail);
}

function formatSender(displayName: string, noReplyEmail: string): string {
  // EMAIL_FROM may already be a full "Name <address>" sender.
  const address = /<([^<>]+)>/.exec(noReplyEmail)?.[1] ?? noReplyEmail;
  return `"${displayName}" <${address.trim()}>`;
}

// Line breaks would inject headers, and quotes or backslashes would end the
// quoted display name early.
function cleanDisplayNamePart(value: string): string {
  return value
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}"\\]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
