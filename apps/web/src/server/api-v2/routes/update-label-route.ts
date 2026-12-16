import { z } from "@hono/zod-openapi";

import { updateLabel } from "@/app/_domains/feedback/_services/update-label";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { LabelNameTakenProblemSchema, ProblemSchema } from "../problem";
import { rethrowLabelRefusal } from "./label-refusal";
import {
  LABEL_EXAMPLE,
  LabelColorInput,
  LabelNameInput,
  LabelSchema,
  toLabelEditor,
} from "./label-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

// Neither field can be cleared, so `null` is refused on each. `id` and the
// timestamps are read-only and refused like any unknown field.
const LabelUpdateSchema = z
  .object({
    name: LabelNameInput.optional(),
    color: LabelColorInput.optional(),
  })
  .strict()
  .openapi("LabelUpdate");

type LabelUpdate = z.infer<typeof LabelUpdateSchema>;

export const updateLabelRoute = createApiV2Route({
  method: "patch",
  path: "/labels/{id}",
  operationId: "updateLabel",
  tags: ["Label"],
  summary: "Update a Label",
  description:
    "Renames or recolours a Label with a JSON Merge Patch and returns it whole: a field absent from the body is left unchanged. Neither field can be cleared, so `null` is refused on it. Every Feedback that carries the Label follows, and none of them changes. Another case of the Label's own name is allowed; a name another Label has, whatever the case, answers `409` `label_name_taken`. The token must cover every Project of the Organization. `application/json` is accepted as well.",
  scopes: ["feedbacks:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Label.",
        example: LABEL_EXAMPLE.id,
      }),
    }),
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: LabelUpdateSchema,
          example: { color: "orange" },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Label, after the change.",
      content: {
        "application/json": {
          schema: LabelSchema,
          example: {
            ...LABEL_EXAMPLE,
            color: "orange",
            updated_at: "2026-12-09T14:30:00.000Z",
          },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown or read-only field, `null` on a field, a blank or too long `name`, or a `color` outside the palette. Each faulty field is pointed at in `errors`.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `feedbacks:write` (`insufficient_scope`), or does not cover every Project (`full_project_coverage_required`).",
      content: problemContent,
    },
    404: {
      description: "No Label of the Organization has this id.",
      content: problemContent,
    },
    409: {
      description:
        "Another Label has this name, whatever the case (`label_name_taken`, with `label`).",
      content: {
        "application/problem+json": { schema: LabelNameTakenProblemSchema },
      },
    },
  },
});

/** Applies the patch to a Label of the token's Organization. */
export function patchLabel(
  id: string,
  body: LabelUpdate,
  apiToken: AuthenticatedApiToken,
) {
  return updateLabel({
    labelId: id,
    name: body.name,
    color: body.color,
    ...toLabelEditor(apiToken),
  }).catch(rethrowLabelRefusal);
}
