import { z } from "@hono/zod-openapi";

import { getLabel } from "@/app/_domains/feedback/_services/get-label";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { LABEL_EXAMPLE, LabelSchema } from "./label-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getLabelRoute = createApiV2Route({
  method: "get",
  path: "/labels/{id}",
  operationId: "getLabel",
  tags: ["Label"],
  summary: "Read a Label",
  description:
    "Returns one Label of the Organization, whatever Projects the token covers. A Label of another Organization answers `404`.",
  scopes: ["feedbacks:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Label.",
        example: LABEL_EXAMPLE.id,
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Label.",
      content: {
        "application/json": { schema: LabelSchema, example: LABEL_EXAMPLE },
      },
    },
    400: {
      description: "A query parameter is unknown.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `feedbacks:read`.",
      content: problemContent,
    },
    404: {
      description: "No Label of the Organization has this id.",
      content: problemContent,
    },
  },
});

/** The Label `id`, among the Organization's own. */
export function readLabel(id: string, apiToken: AuthenticatedApiToken) {
  return getLabel({ labelId: id, organizationId: apiToken.organizationId });
}
