import { API_TOKEN_SCOPES } from "../../_services/create-agent-token.schema";
import {
  AGENT_TOKEN_RESOURCE_OPTIONS,
  AGENT_TOKEN_SINGLE_SCOPES,
} from "../_features/agent-tokens/agent-token-scope-options";

/**
 * What an API token may do, in the words of the creation form: one line per
 * level of access, or a single line when it holds everything or every read.
 */
export function describeAgentTokenScopes(scopes: readonly string[]): string[] {
  const holds = (scope: string) => scopes.includes(scope);

  if (API_TOKEN_SCOPES.every(holds)) return ["Full access"];

  const isReadOnly =
    AGENT_TOKEN_RESOURCE_OPTIONS.every(({ read }) => holds(read)) &&
    scopes.every((scope) => scope.endsWith(":read"));
  if (isReadOnly) return ["Read-only access"];

  const labelsWhere = (read: boolean, write: boolean) =>
    AGENT_TOKEN_RESOURCE_OPTIONS.filter(
      (option) => holds(option.read) === read && holds(option.write) === write,
    ).map(({ label }) => label);

  const levels = [
    { level: "Read and write", labels: labelsWhere(true, true) },
    { level: "Read", labels: labelsWhere(true, false) },
    { level: "Write", labels: labelsWhere(false, true) },
  ];

  return [
    ...levels
      .filter(({ labels }) => labels.length > 0)
      .map(({ level, labels }) => `${level}: ${labels.join(", ")}`),
    ...AGENT_TOKEN_SINGLE_SCOPES.filter(({ scope }) => holds(scope)).map(
      ({ label }) => label,
    ),
  ];
}
