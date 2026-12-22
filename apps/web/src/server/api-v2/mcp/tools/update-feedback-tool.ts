import { z } from "zod";

import { hasApiTokenScope } from "../../../api-tokens/has-api-token-scope";
import { feedbackSerializerFor } from "../../routes/feedback-schema";
import {
  patchFeedback,
  updateFeedbackRoute,
} from "../../routes/update-feedback-route";
import type { McpCaller } from "../authenticate-mcp-caller";
import { defineMcpTool } from "../define-mcp-tool";
import { mcpStatusInput } from "../mcp-status-input";
import { mcpTriageUpdateInput } from "../mcp-triage-input";

/**
 * Whether `caller` sees `update_feedback`, else `update_feedback_status`: the
 * two names of the Status tool are never announced together.
 */
export function holdsFeedbackWrite(caller: McpCaller) {
  return hasApiTokenScope(caller.scopes, "feedbacks:write");
}

export const updateFeedbackTool = defineMcpTool({
  name: "update_feedback",
  description: [
    "Changes a Feedback: sets its Status, says that no reply is needed with `awaiting_reply: false`, and triages it with `assignee`, `labels`, `priority` and `due_date`. The Activity attributes each change to the API token, or to the Member who connected the client.",
    "Set `in_progress` when you start working on a fix and `resolved` when it is done. A resolution can be emailed to the Reviewer; `notify: false` keeps it silent.",
    "`labels` replaces the whole list of Labels: send the ones to keep with the one to add. The arguments are checked together: one faulty argument changes nothing.",
    "Answers the Feedback's `id`, `status`, `awaiting_reply`, `assignee`, `labels`, `priority` and `due_date`.",
  ].join(" "),
  operation: updateFeedbackRoute,
  hints: { openWorld: true },
  alsoRequires: holdsFeedbackWrite,
  input: z
    .object({
      feedback_id: z
        .string()
        .min(1)
        .describe("The Feedback `id`, from `list_feedbacks`."),
      status: mcpStatusInput
        .optional()
        .describe(
          "`new`, `in_progress`, `resolved` or `archived`. `closed` is read as `archived`. Absent leaves the Status unchanged.",
        ),
      notify: z
        .boolean()
        .optional()
        .describe(
          "Only with `status`. `false` keeps a resolution from being emailed to the Reviewer. `true` by default.",
        ),
      awaiting_reply: z
        .literal(false, {
          error:
            "Only `false` is accepted: a Reply of the Reviewer starts Awaiting reply.",
        })
        .optional()
        .describe(
          "`false` says that no reply is needed and ends Awaiting reply. `true` is refused.",
        ),
      ...mcpTriageUpdateInput,
    })
    .strict()
    .refine(({ notify, status }) => notify === undefined || status, {
      path: ["notify"],
      message: "`notify` is accepted only together with `status`.",
    }),
  call: async ({ feedback_id, ...update }, { caller }) => {
    const { id, status, awaiting_reply, assignee, labels, priority, due_date } =
      feedbackSerializerFor(caller)(
        await patchFeedback(feedback_id, update, caller),
      );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            id,
            status,
            awaiting_reply,
            assignee,
            labels,
            priority,
            due_date,
          }),
        },
      ],
    };
  },
});
