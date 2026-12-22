import { z } from "@hono/zod-openapi";

import { LABELS_PER_ORGANIZATION } from "@/app/_domains/feedback";
import { createLabel } from "@/app/_domains/feedback/_services/create-label";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import {
  LabelNameTakenProblemSchema,
  LimitProblemSchema,
  ProblemSchema,
} from "../problem";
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

const LabelCreateSchema = z
  .object({
    name: LabelNameInput,
    color: LabelColorInput.optional().openapi({
      description:
        "One of the palette. Left out, the Label takes the colour the Organization's Labels use least, the first of the palette on a tie.",
      example: "red",
    }),
  })
  .strict()
  .openapi("LabelCreate");

type LabelCreate = z.infer<typeof LabelCreateSchema>;

export const createLabelRoute = createApiV2Route({
  method: "post",
  path: "/labels",
  operationId: "createLabel",
  tags: ["Label"],
  summary: "Create a Label",
  description: `Creates a Label in the token's Organization and returns it. Only \`name\` is required. The Labels are shared by every Project, so the token must cover every Project of the Organization: a token restricted to some Projects answers \`403\` \`full_project_coverage_required\`. A name another Label has, whatever the case, answers \`409\` \`label_name_taken\` with that Label. An Organization that holds ${LABELS_PER_ORGANIZATION} Labels answers \`403\` \`limit_reached\`, on every Plan and on a self-hosted instance.`,
  scopes: ["feedbacks:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: LabelCreateSchema,
          example: { name: "Bug", color: "red" },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Label is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`.",
      headers: {
        Location: {
          description: "The URL of the created Label.",
          schema: {
            type: "string",
            example: `/api/v2/labels/${LABEL_EXAMPLE.id}`,
          },
        },
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": { schema: LabelSchema, example: LABEL_EXAMPLE },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field, a missing, blank or too long `name`, `null` on a field, or a `color` outside the palette. Each faulty field is pointed at in `errors`.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: `The token does not hold \`feedbacks:write\` (\`insufficient_scope\`), does not cover every Project (\`full_project_coverage_required\`), or the Organization holds ${LABELS_PER_ORGANIZATION} Labels (\`limit_reached\`, with \`resource\`, \`limit\` and \`current\`).`,
      content: {
        "application/problem+json": { schema: LimitProblemSchema },
      },
    },
    409: {
      description:
        "Another Label has this name, whatever the case (`label_name_taken`, with `label`), or a request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: {
        "application/problem+json": { schema: LabelNameTakenProblemSchema },
      },
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
  },
});

/** Creates the Label in the token's Organization. */
export function postLabel(body: LabelCreate, apiToken: AuthenticatedApiToken) {
  return createLabel({
    organizationId: apiToken.organizationId,
    name: body.name,
    color: body.color,
    ...toLabelEditor(apiToken),
  }).catch(rethrowLabelRefusal);
}

/** Where the created Label is read, for the `Location` header. */
export function labelLocation(labelId: string) {
  return `/api/v2/labels/${labelId}`;
}
