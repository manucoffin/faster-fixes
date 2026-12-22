import type { CreateAgentTokenInput } from "../../../_services/create-agent-token.schema";

type AgentTokenScope = CreateAgentTokenInput["scopes"][number];

/** The scope pairs as the creation form names them, one row per resource. */
export const AGENT_TOKEN_RESOURCE_OPTIONS = [
  { label: "Feedback", read: "feedbacks:read", write: "feedbacks:write" },
  { label: "Projects", read: "projects:read", write: "projects:write" },
  { label: "Reviewers", read: "reviewers:read", write: "reviewers:write" },
  { label: "Webhooks", read: "webhooks:read", write: "webhooks:write" },
  { label: "Comments", read: "comments:read", write: "comments:write" },
] as const satisfies readonly {
  label: string;
  read: AgentTokenScope;
  write: AgentTokenScope;
}[];

/** The scopes outside the pairs. The legacy ones are no longer offered. */
export const AGENT_TOKEN_SINGLE_SCOPES = [
  { scope: "comments:reply", label: "Reply to comments", legacy: false },
  {
    scope: "feedbacks:update_status",
    label: "Update feedback status",
    legacy: true,
  },
  { scope: "feedbacks:create", label: "Create feedback", legacy: true },
] as const;

export const AGENT_TOKEN_EXPIRY_OPTIONS = [
  { value: "never", label: "No expiration" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "365 days" },
] as const satisfies readonly {
  value: CreateAgentTokenInput["expiry"];
  label: string;
}[];
