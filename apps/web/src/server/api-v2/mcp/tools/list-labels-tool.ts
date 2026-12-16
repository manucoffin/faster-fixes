import { z } from "zod";

import { sortValues } from "../../list-query";
import { serializeLabel } from "../../routes/label-schema";
import {
  LABEL_SORT_FIELDS,
  listLabelsRoute,
  readLabelPage,
} from "../../routes/list-labels-route";
import { defineMcpTool } from "../define-mcp-tool";
import { jsonPageResult, mcpPaginationInput } from "../mcp-tool-result";

export const listLabelsTool = defineMcpTool({
  name: "list_labels",
  description:
    "Lists the Organization's Labels, newest first, with their `id`, name and colour: the team's own words to sort Feedback, such as `Bug` or `Copy`. Pass an `id` to `update_feedback` in `labels`, or to `list_feedbacks` as `label`. Labels belong to the Organization and are shared by its Projects, so the list ignores the default Project. The Organization holds 100 Labels at most: `limit: 100` reads them all at once.",
  operation: listLabelsRoute,
  hints: { readOnly: true },
  input: z
    .object({
      sort: z
        .enum(sortValues(LABEL_SORT_FIELDS))
        .default("-created_at")
        .describe(
          "`created_at` or `updated_at`, prefixed with `-` for descending. `-created_at` by default.",
        ),
      ...mcpPaginationInput,
    })
    .strict(),
  call: async ({ sort, limit, cursor }, { caller }) => {
    const { labels, nextCursor } = await readLabelPage(
      { sort, limit, cursor },
      caller,
    );
    return jsonPageResult(
      "list_labels",
      labels.map(serializeLabel),
      nextCursor,
    );
  },
});
