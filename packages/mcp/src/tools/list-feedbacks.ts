import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FasterFixesClient } from "../api-client";
import { FeedbackStatusEnum } from "../schemas";

export function registerListFeedbacks(
  server: McpServer,
  client: FasterFixesClient,
) {
  server.registerTool(
    "list_feedbacks",
    {
      title: "List Feedbacks",
      description:
        "List feedback items from Faster Fixes. Returns client feedback with page URL, CSS selector, click coordinates, viewport info, browser details, screenshot, the console logs and network requests captured before submission, and the Custom metadata the site attached (such as a user ID, release or tenant). Feedback left on a video carries the video id and a selection instead: the time in milliseconds and, when marked, a point or area in normalized 0..1 frame coordinates. Pass video_id (from list_videos) to list one video's feedback. Feedback with a recording carries one Recording line with its duration and, when known, its number of steps: call get_feedback with its ID to read the timeline of what the reviewer did. A narrated recording, where the reviewer spoke while browsing, is listed with the first sentence they said and no console or network logs: get_feedback returns its timeline and the transcript of what was said, under \"What's wrong\" and in the Timeline, and a pending transcript is worth a second get_feedback call a minute later. Use format=markdown for agent-readable output. Workflow: list feedbacks → get one in full with get_feedback → fix the issue in code → update status to resolved.",
      inputSchema: {
        status: FeedbackStatusEnum.optional().describe(
          "Filter by feedback status",
        ),
        page_url: z
          .string()
          .url()
          .optional()
          .describe("Filter by the page URL where feedback was submitted"),
        video_id: z
          .string()
          .uuid()
          .optional()
          .describe(
            "Filter by a video id from list_videos. Cannot be combined with page_url",
          ),
        format: z
          .enum(["json", "markdown"])
          .optional()
          .default("markdown")
          .describe("Response format. Use markdown for readable output"),
      },
    },
    async ({ status, page_url, video_id, format }) => {
      try {
        const result = await client.listFeedbacks({
          status,
          page_url,
          video: video_id,
          format,
        });

        if (typeof result === "string") {
          return { content: [{ type: "text" as const, text: result }] };
        }

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error";
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        };
      }
    },
  );
}
