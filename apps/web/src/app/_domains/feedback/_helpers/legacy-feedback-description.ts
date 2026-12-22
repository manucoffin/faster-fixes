/**
 * The Feedback's Description was published as `comment` before the rename.
 * Three edges keep that word, each translating in one place with this function:
 * API v1, the Widget and Video review routes, and Webhook Payload version 1.
 * The key keeps its position, so a published document reads as before.
 */
export function toLegacyFeedbackDescription<T extends { description: string }>(
  item: T,
): Omit<T, "description"> & { comment: string } {
  return Object.fromEntries(
    Object.entries(item).map(([key, value]) =>
      key === "description" ? ["comment", value] : [key, value],
    ),
  ) as Omit<T, "description"> & { comment: string };
}
