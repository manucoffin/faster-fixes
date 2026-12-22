import { z } from "zod";

import { sortValues } from "../../list-query";
import {
  listMembersRoute,
  MEMBER_SORT_FIELDS,
  readMemberPage,
  serializeMember,
} from "../../routes/list-members-route";
import { defineMcpTool } from "../define-mcp-tool";
import { jsonPageResult, mcpPaginationInput } from "../mcp-tool-result";

export const listMembersTool = defineMcpTool({
  name: "list_members",
  description:
    "Lists the Members of the Organization, newest first: the people of the team a Feedback can be handled by, with their `id`, name and Role. Members belong to the Organization, so the list ignores the default Project. No email address is returned.",
  operation: listMembersRoute,
  hints: { readOnly: true },
  input: z
    .object({
      sort: z
        .enum(sortValues(MEMBER_SORT_FIELDS))
        .default("-created_at")
        .describe(
          "`created_at` or `updated_at`, prefixed with `-` for descending. `-created_at` by default.",
        ),
      ...mcpPaginationInput,
    })
    .strict(),
  call: async ({ sort, limit, cursor }, { caller }) => {
    const { members, nextCursor } = await readMemberPage(
      { sort, limit, cursor },
      caller,
    );
    return jsonPageResult(
      "list_members",
      members.map(serializeMember),
      nextCursor,
    );
  },
});
