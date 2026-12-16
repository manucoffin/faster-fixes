export const DEFAULT_BASE_URL = "https://www.faster-fixes.com";

export type BridgeConfig = {
  token: string;
  /** An `id` or a `proj_` public ID, sent to the instance as the default Project. */
  project: string | undefined;
  baseUrl: string;
};

type Env = Record<string, string | undefined>;

/** A variable set to blanks counts as unset. */
function read(env: Env, name: string) {
  const value = env[name]?.trim();
  return value === "" ? undefined : value;
}

/** The configuration from the environment, or the sentence that stops the bridge. */
export function readConfig(
  env: Env,
): { config: BridgeConfig } | { error: string } {
  const token = read(env, "FASTER_FIXES_TOKEN");
  if (!token) {
    return {
      error:
        "FASTER_FIXES_TOKEN is not set. Create an API token in the Faster Fixes dashboard, under Integrations, then API tokens.",
    };
  }
  return {
    config: {
      token,
      project: read(env, "FASTER_FIXES_PROJECT"),
      baseUrl: read(env, "FASTER_FIXES_URL") ?? DEFAULT_BASE_URL,
    },
  };
}

/** The address of the instance's MCP server, with the default Project if any. */
export function mcpUrl({ baseUrl, project }: BridgeConfig) {
  // Appended as 0.x did, so a base URL with a path keeps it.
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/api/mcp`);
  if (project) url.searchParams.set("project", project);
  return url;
}
