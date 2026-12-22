import { z } from "@hono/zod-openapi";

import { deleteLabel } from "@/app/_domains/feedback/_services/delete-label";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { rethrowLabelRefusal } from "./label-refusal";
import { LABEL_EXAMPLE, toLabelEditor } from "./label-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteLabelRoute = createApiV2Route({
  method: "delete",
  path: "/labels/{id}",
  operationId: "deleteLabel",
  tags: ["Label"],
  summary: "Delete a Label",
  description:
    "Deletes a Label for good and removes it from every Feedback that carries it. No confirmation is asked. No Activity entry is written and no Feedback's `updated_at` moves; the entries that already cite the Label keep its name. The token must cover every Project of the Organization. A second call answers `404`.",
  scopes: ["feedbacks:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Label.",
        example: LABEL_EXAMPLE.id,
      }),
    }),
  },
  responses: {
    204: { description: "The Label is deleted, and gone from every Feedback." },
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
  },
});

/** Deletes a Label of the token's Organization. */
export async function removeLabel(id: string, apiToken: AuthenticatedApiToken) {
  await deleteLabel({ labelId: id, ...toLabelEditor(apiToken) }).catch(
    rethrowLabelRefusal,
  );
}
