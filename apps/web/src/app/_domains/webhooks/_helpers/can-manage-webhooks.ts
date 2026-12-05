/**
 * Whether a Member role manages Webhook endpoints: `owner` and `admin`, the
 * roles that connect an Integration. A `member` gets nothing of webhooks,
 * since their payloads carry Feedback from every Project.
 */
export function canManageWebhooks(role: string | null | undefined): boolean {
  return role === "owner" || role === "admin";
}
