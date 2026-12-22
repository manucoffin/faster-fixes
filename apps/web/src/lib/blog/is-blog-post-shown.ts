type BlogPostVisibility = { draft?: boolean };

/**
 * A draft post renders on the dev server only, so it can be checked there
 * before the day it goes out, and stays out of every production build.
 */
export function isBlogPostShown(
  { draft }: BlogPostVisibility,
  nodeEnv: string | undefined,
): boolean {
  return !draft || nodeEnv === "development";
}
