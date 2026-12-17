import { z } from "zod";

import { sortValues } from "../../list-query";
import {
  listVideosRoute,
  readVideoPage,
  VIDEO_SORT_FIELDS,
} from "../../routes/list-videos-route";
import { serializeVideo } from "../../routes/video-schema";
import { resolveProjectFilter } from "../default-project";
import { defineMcpTool } from "../define-mcp-tool";
import { jsonPageResult, mcpPaginationInput } from "../mcp-tool-result";

export const listVideosTool = defineMcpTool({
  name: "list_videos",
  description:
    "Lists the Videos ready for review of every Project the credential reaches, newest first, or of the default Project when the server's URL sets one. Each carries its `id`, its title, its duration in milliseconds and its count of open Feedback. Pass an `id` to `list_feedbacks` as `video_id` to read that Video's Feedback. The video file itself is never returned.",
  operation: listVideosRoute,
  hints: { readOnly: true },
  input: z
    .object({
      project: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A Project `id`, from `list_projects`. Replaces the default Project for this call.",
        ),
      sort: z
        .enum(sortValues(VIDEO_SORT_FIELDS))
        .default("-created_at")
        .describe(
          "`created_at` or `updated_at`, prefixed with `-` for descending. `-created_at` by default.",
        ),
      ...mcpPaginationInput,
    })
    .strict(),
  call: async (
    { project, sort, limit, cursor },
    { caller, defaultProject },
  ) => {
    const resolved = resolveProjectFilter(project, defaultProject, caller);
    const { videos, nextCursor } = await readVideoPage(
      {
        limit,
        cursor,
        sort,
        project: resolved ? [resolved] : undefined,
      },
      caller,
    );
    return jsonPageResult(
      "list_videos",
      videos.map(serializeVideo),
      nextCursor,
    );
  },
});
