import type { McpCaller } from "./authenticate-mcp-caller";
import type { McpTool } from "./define-mcp-tool";
import {
  addInternalNoteTool,
  replyToReviewerTool,
} from "./tools/comment-tools";
import { createFeedbacksTool } from "./tools/create-feedbacks-tool";
import { getFeedbackTool } from "./tools/get-feedback-tool";
import { listFeedbacksTool } from "./tools/list-feedbacks-tool";
import { listProjectsTool } from "./tools/list-projects-tool";
import { listVideosTool } from "./tools/list-videos-tool";
import { updateFeedbackStatusTool } from "./tools/update-feedback-status-tool";
import { updateFeedbackTool } from "./tools/update-feedback-tool";

/**
 * Every tool of the MCP server, each exposing one v2 operation. It grows by
 * additions only: a renamed tool keeps its old name as an alias (ADR-0041).
 */
export const MCP_CATALOGUE: readonly McpTool[] = [
  listProjectsTool,
  listFeedbacksTool,
  getFeedbackTool,
  listVideosTool,
  updateFeedbackTool,
  updateFeedbackStatusTool,
  createFeedbacksTool,
  addInternalNoteTool,
  replyToReviewerTool,
];

/**
 * The tools `caller` may use, read on each request so a change of scopes
 * takes effect on the next one. A tool left out is unknown to the caller.
 */
export function announcedToolsFor(caller: McpCaller) {
  return MCP_CATALOGUE.filter((tool) => tool.isAnnouncedTo(caller));
}
