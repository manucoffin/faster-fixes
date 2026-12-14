import { z } from "@hono/zod-openapi";

import { getFeedback } from "@/app/_domains/feedback/_services/get-feedback";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { FeedbackSchema, serializeFeedback } from "./feedback-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getFeedbackRoute = createApiV2Route({
  method: "get",
  path: "/feedbacks/{id}",
  operationId: "getFeedback",
  tags: ["Feedback"],
  summary: "Read a Feedback.",
  description:
    "Returns one Feedback with everything needed to act on it: the Reviewer's description, where it was given, the page context, the diagnostic trail and the Recording with its steps. A Feedback of a Project the token does not cover answers `404`.",
  scopes: ["feedbacks:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Feedback.",
        example: "11111111-1111-4111-8111-111111111111",
      }),
    }),
  },
  responses: {
    200: {
      description: "The Feedback.",
      content: {
        "application/json": {
          schema: FeedbackSchema,
          example: {
            id: "11111111-1111-4111-8111-111111111111",
            status: "new",
            description: "The save button does nothing.",
            project: {
              id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
              name: "Marketing site",
            },
            reviewer: {
              id: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
              name: "Dana",
            },
            video_id: null,
            page_url: "https://client.example/settings",
            selection: null,
            selector: "#save",
            click_x: 412,
            click_y: 230,
            viewport_width: 1280,
            viewport_height: 800,
            browser_name: "Chrome",
            browser_version: "142",
            os: "macOS",
            screenshot_url: "https://assets.example/screenshots/abc.png",
            metadata: { elementDescription: 'button "Save"' },
            diagnostic_trail: {
              console: [
                {
                  level: "error",
                  message: "Save failed",
                  occurred_at: "2026-11-04T09:12:30.000Z",
                  count: 1,
                },
              ],
              network: [
                {
                  method: "POST",
                  url: "https://client.example/api/settings",
                  status: 500,
                  duration_ms: 120,
                  occurred_at: "2026-11-04T09:12:29.880Z",
                },
              ],
              left_out: null,
            },
            custom_metadata: { plan: "pro" },
            recording: null,
            created_at: "2026-11-04T09:12:33.000Z",
            updated_at: "2026-11-05T14:02:10.000Z",
          },
        },
      },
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
      description: "No Feedback with this id in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** The Feedback `id` in the `Feedback` shape, among the covered Projects only. */
export async function readFeedback(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  const feedback = await getFeedback({
    feedbackId: id,
    projectIds: apiToken.projects.map((project) => project.id),
  });
  return serializeFeedback(feedback);
}
