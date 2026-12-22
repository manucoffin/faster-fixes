// Mirrors `authorizeReviewerWrite`, which refuses every other Role.
export function canWriteReviewers(role: string | null | undefined): boolean {
  return role === "owner" || role === "admin";
}
