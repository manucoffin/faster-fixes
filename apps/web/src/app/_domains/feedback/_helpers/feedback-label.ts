import { z } from "zod";

// The rules of a Label (CONTEXT.md), the same for the dashboard and the API.
// Imports nothing but `zod`, so a schema may read it.

/** The closed palette, in its order of preference for a default colour. */
export const LABEL_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "indigo",
  "purple",
  "pink",
  "gray",
] as const;

export const LabelColorEnum = z.enum(LABEL_COLORS);

export type LabelColor = z.infer<typeof LabelColorEnum>;

/** On every Plan and on a self-hosted instance. */
export const LABELS_PER_ORGANIZATION = 100;

/** The most Labels one Feedback carries. */
export const LABELS_PER_FEEDBACK = 10;

export const LABEL_NAME_MAX_LENGTH = 50;

/** The name as kept: trimmed, its inner spaces collapsed, its case untouched. */
export function normalizeLabelName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

/** What two names must differ by to be two Labels: anything but case and spaces. */
export function toLabelNameKey(name: string) {
  return normalizeLabelName(name).toLowerCase();
}

export const LabelNameSchema = z
  .string()
  .transform(normalizeLabelName)
  .pipe(
    z
      .string()
      .min(1, "Enter a name.")
      .max(
        LABEL_NAME_MAX_LENGTH,
        `Use ${LABEL_NAME_MAX_LENGTH} characters at most.`,
      ),
  );

/**
 * The colour a new Label takes when none is given: the one the Organization's
 * Labels use least, the first of the palette on a tie.
 */
export function pickDefaultLabelColor(
  usedColors: readonly string[],
): LabelColor {
  const counts = new Map<string, number>();
  for (const color of usedColors) {
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  let least: LabelColor = LABEL_COLORS[0];
  for (const color of LABEL_COLORS) {
    if ((counts.get(color) ?? 0) < (counts.get(least) ?? 0)) least = color;
  }
  return least;
}

/** Only these Roles delete a Label, which removes it from every Feedback at once. */
export function canDeleteLabel(role: string) {
  return role === "owner" || role === "admin";
}
