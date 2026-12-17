import { z } from "zod";

import { toLegacyFeedbackStatus } from "@/app/_domains/feedback";

import { feedbackSerializerFor } from "../../routes/feedback-schema";
import {
  patchFeedback,
  updateFeedbackRoute,
} from "../../routes/update-feedback-route";
import { defineMcpTool } from "../define-mcp-tool";
import { mcpStatusInput } from "../mcp-status-input";
import { holdsFeedbackWrite } from "./update-feedback-tool";

/**
 * The 0.x name of the Status tool, kept with its arguments and its answer for
 * a token holding only the legacy `feedbacks:update_status`. A token holding
 * `feedbacks:write` sees `update_feedback` instead.
 */
export const updateFeedbackStatusTool = defineMcpTool({
  name: "update_feedback_status",
  description:
    "Updates the Status of a Feedback. Use `in_progress` when you start working on a fix, and `resolved` when the fix is complete. The Activity attributes the change to the API token, or to the Member who connected the client.",
  operation: updateFeedbackRoute,
  hints: { openWorld: true },
  alsoRequires: (caller) => !holdsFeedbackWrite(caller),
  input: z
    .object({
      feedback_id: z
        .string()
        .min(1)
        .describe("The Feedback `id`, from `list_feedbacks`."),
      status: mcpStatusInput.describe(
        "`new`, `in_progress`, `resolved` or `closed`. `archived` is read as `closed`.",
      ),
    })
    .strict(),
  call: async ({ feedback_id, status }, { caller }) => {
    const updated = feedbackSerializerFor(caller)(
      await patchFeedback(feedback_id, { status }, caller),
    );
    // The 0.x answer, with the legacy Status words.
    const legacyStatus = toLegacyFeedbackStatus(updated.status);
    return {
      content: [
        {
          type: "text",
          text: `Feedback ${updated.id} status updated to "${legacyStatus}".`,
        },
      ],
    };
  },
});
