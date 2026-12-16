import { z } from "@hono/zod-openapi";

import {
  LABEL_COLORS,
  LABEL_NAME_MAX_LENGTH,
  LabelNameSchema,
} from "@/app/_domains/feedback";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";

const COLOR_LIST = LABEL_COLORS.map((color) => `\`${color}\``).join(", ");

/** A name as both create and update take it, normalised as the dashboard does. */
export const LabelNameInput = z
  .string()
  .pipe(LabelNameSchema)
  .openapi({
    type: "string",
    description: `Trimmed, its inner spaces collapsed, 1 to ${LABEL_NAME_MAX_LENGTH} characters. The case sent is kept for display, but two Labels cannot share a name whatever the case: \`Bug\` and \`bug\` are one Label.`,
    example: "Bug",
  });

/** One of the closed palette, never a hex code. */
export const LabelColorInput = z.enum(LABEL_COLORS).openapi({
  description: `One of ${COLOR_LIST}. Each renders in a light and a dark tint that keep the text readable.`,
  example: "red",
});

export const LabelSchema = z
  .object({
    id: z.string().openapi({
      description:
        "The id a Feedback's `labels` takes, and the `{id}` of the Label operations.",
      example: "5b7d9f1a-3c5e-4a7b-9d1f-3e5a7c9b1d2f",
    }),
    name: z.string().openapi({
      description: "In the case it was given, unique whatever the case.",
      example: "Bug",
    }),
    color: z.enum(LABEL_COLORS).openapi({
      description: `One of ${COLOR_LIST}.`,
      example: "red",
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-12-02T10:15:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: "ISO 8601, UTC. Moves on a rename or a recolour only.",
      example: "2026-12-02T10:15:00.000Z",
    }),
  })
  .openapi("Label");

type ApiV2Label = z.infer<typeof LabelSchema>;

/** The Label the reference shows, in a read and in a list. */
export const LABEL_EXAMPLE: ApiV2Label = {
  id: "5b7d9f1a-3c5e-4a7b-9d1f-3e5a7c9b1d2f",
  name: "Bug",
  color: "red",
  created_at: "2026-12-02T10:15:00.000Z",
  updated_at: "2026-12-02T10:15:00.000Z",
};

type LabelRead = {
  id: string;
  name: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
};

/** A Label in the v2 conventions. */
export function serializeLabel(label: LabelRead): ApiV2Label {
  return {
    id: label.id,
    name: label.name,
    // The column holds a palette name only: the Label services write no other.
    color: label.color as ApiV2Label["color"],
    created_at: label.createdAt.toISOString(),
    updated_at: label.updatedAt.toISOString(),
  };
}

/**
 * The token as the Label services judge it: its Organization, and whether it
 * covers every Project, which every change to the shared list requires.
 */
export function toLabelEditor(apiToken: AuthenticatedApiToken) {
  return {
    apiToken: {
      organizationId: apiToken.organizationId,
      coversEveryProject: apiToken.coveredProjectIds === null,
    },
  };
}
