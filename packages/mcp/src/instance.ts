import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

import type { PackageInfo } from "./bridge";
import { type BridgeConfig, mcpUrl } from "./config";

type Fetch = typeof fetch;

export type InstanceOptions = {
  config: BridgeConfig;
  /** This package, named in the `User-Agent` of every request. */
  packageInfo: PackageInfo;
  fetch?: Fetch;
};

/**
 * The instance refused the bridge for good: the token (`401`), or an
 * instance with no `/api/mcp` (`404`). Retrying cannot help.
 */
export class InstanceRefusedError extends Error {
  constructor(readonly status: 401 | 404) {
    super(
      status === 401
        ? "The Faster Fixes instance refused FASTER_FIXES_TOKEN: it is unknown, revoked or expired. Create a new API token in the dashboard, under Integrations, then API tokens."
        : "This Faster Fixes instance has no MCP server at /api/mcp. Upgrade the instance, or stay on @fasterfixes/mcp 0.x.",
    );
    this.name = "InstanceRefusedError";
  }
}

/**
 * The MCP client connected to the instance's `/api/mcp`, connected on first
 * use. A failed connection is forgotten, so the next use tries again.
 */
export function createInstance({
  config,
  packageInfo,
  fetch: baseFetch = fetch,
}: InstanceOptions) {
  const userAgent = `${packageInfo.name}/${packageInfo.version}`;
  let connecting: Promise<Client> | undefined;

  async function connect() {
    // The SDK wraps HTTP failures in its own errors; the status read here is
    // the one that decides whether the bridge may go on.
    let refusal: 401 | 404 | undefined;
    const instanceFetch: Fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("User-Agent", userAgent);
      const response = await baseFetch(input, { ...init, headers });
      if (response.status === 401 || response.status === 404) {
        refusal = response.status;
      }
      return response;
    };

    const client = new Client(
      { name: packageInfo.name, version: packageInfo.version },
      // The 2.x client stays on the legacy revisions unless told to probe.
      { versionNegotiation: { mode: "auto" } },
    );
    const transport = new StreamableHTTPClientTransport(mcpUrl(config), {
      fetch: instanceFetch,
      requestInit: { headers: { Authorization: `Bearer ${config.token}` } },
    });
    try {
      await client.connect(transport);
    } catch (error) {
      await client.close().catch(() => undefined);
      if (refusal) throw new InstanceRefusedError(refusal);
      throw error;
    }
    return client;
  }

  return {
    client(): Promise<Client> {
      connecting ??= connect().catch((error: unknown) => {
        connecting = undefined;
        throw error;
      });
      return connecting;
    },
    async close() {
      const pending = connecting;
      connecting = undefined;
      if (pending) await (await pending.catch(() => null))?.close();
    },
  };
}

export type Instance = ReturnType<typeof createInstance>;
