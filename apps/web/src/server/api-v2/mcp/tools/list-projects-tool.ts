import { z } from "zod";

import {
  listProjectsRoute,
  readProjectPage,
} from "../../routes/list-projects-route";
import { serializeProject } from "../../routes/project-schema";
import { defineMcpTool } from "../define-mcp-tool";
import { jsonPageResult, mcpPaginationInput } from "../mcp-tool-result";

export const listProjectsTool = defineMcpTool({
  name: "list_projects",
  description:
    "Lists the Projects the credential reaches, newest first: each client site with its `id`, which the other tools take, and its `public_id`, which the Embed takes.",
  operation: listProjectsRoute,
  hints: { readOnly: true },
  input: z.object(mcpPaginationInput).strict(),
  call: async ({ limit, cursor }, { caller }) => {
    const { projects, nextCursor } = await readProjectPage(
      { limit, cursor, sort: "-created_at" },
      caller,
    );
    return jsonPageResult(
      "list_projects",
      projects.map(serializeProject),
      nextCursor,
    );
  },
});
