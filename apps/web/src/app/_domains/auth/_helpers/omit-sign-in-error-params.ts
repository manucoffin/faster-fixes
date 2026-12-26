/**
 * Drops what a failed GitHub sign-in added to a page's query. The query of an
 * MCP connection is signed as a whole, so it only verifies without them.
 */
export function omitSignInErrorParams<T extends Record<string, unknown>>(
  query: T,
) {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([key]) => key !== "error" && key !== "error_description",
    ),
  ) as Omit<T, "error" | "error_description">;
}
