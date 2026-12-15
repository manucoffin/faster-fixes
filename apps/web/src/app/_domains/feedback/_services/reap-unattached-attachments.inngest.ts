import { inngest } from "@/server/inngest";

import { deleteUnattachedAttachments } from "./delete-unattached-attachments";

/**
 * Frees the Attachment storage an upload never attached holds: a Reviewer
 * who closes the Widget after picking a file never sends the Feedback.
 */
export const reapUnattachedAttachments = inngest.createFunction(
  {
    id: "reap-unattached-attachments",
    retries: 1,
    triggers: [{ cron: "TZ=UTC 0 * * * *" }],
  },
  async ({ step }) =>
    step.run("delete-unattached-attachments", () =>
      deleteUnattachedAttachments(new Date()),
    ),
);
