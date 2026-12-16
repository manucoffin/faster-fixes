import { ProblemError } from "../problem-error";
import type { McpCaller } from "./authenticate-mcp-caller";

/** The query parameter of the MCP URL that sets the default Project. */
export const DEFAULT_PROJECT_PARAMETER = "project";

/**
 * The default Project as the URL gives it, `null` when the parameter is
 * absent or empty. Read as it is: it is resolved only by a tool that uses it.
 */
export function readDefaultProject(url: string) {
  const value = new URL(url).searchParams.get(DEFAULT_PROJECT_PARAMETER);
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
}

/**
 * The Project a call is narrowed to: the one it names, else the default
 * Project, else none, which covers every Project the caller reaches.
 *
 * The default accepts an `id` or a public ID, since the public ID is what a
 * 0.x configuration holds. A default that names no Project the caller reaches
 * is refused rather than read as an empty list. It is a filter, never a
 * limit: the token's coverage stays the only boundary.
 */
export function resolveProjectFilter(
  named: string | undefined,
  defaultProject: string | null,
  caller: McpCaller,
) {
  if (named) return named;
  if (!defaultProject) return undefined;

  const project = caller.projects.find(
    ({ id, publicId }) => id === defaultProject || publicId === defaultProject,
  );
  if (project) return project.id;

  throw new ProblemError({
    status: 404,
    code: "not_found",
    detail: `The default Project set by \`?${DEFAULT_PROJECT_PARAMETER}=${defaultProject}\` in the MCP server's URL names no Project this API token covers. Correct the \`${DEFAULT_PROJECT_PARAMETER}\` parameter of the URL, or remove it to cover every Project.`,
  });
}

/**
 * The refusal of a tool that needs a Project when the call names none and
 * the URL sets no default. `action` says what the Project is for, as in
 * "Name the Project to import into".
 */
export function missingProjectProblem(action: string) {
  return new ProblemError({
    status: 400,
    code: "validation_failed",
    detail: "The arguments are invalid. See each faulty one below.",
    errors: [
      {
        pointer: "project",
        code: "required",
        detail: `${action}, or set a default Project with \`?${DEFAULT_PROJECT_PARAMETER}=\` in the MCP server's URL.`,
      },
    ],
  });
}
