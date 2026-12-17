import { auth } from "@/server/auth";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";

type PageSearchParams = Record<string, string | string[] | undefined>;

type McpSignInQuery =
  | { kind: "none" }
  | { kind: "expired" }
  | { kind: "valid"; query: URLSearchParams };

/** The query as the provider signed it, one entry per value. */
function toSearchParams(searchParams: PageSearchParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    for (const item of [value].flat()) {
      if (item !== undefined) params.append(key, item);
    }
  }
  return params;
}

/**
 * Reads the signed OAuth query the provider puts on the URL of a page of an
 * MCP connection's flow. `none` when the page was reached outside a flow,
 * `expired` when the signature is altered or past its 10 minutes.
 */
export async function getMcpSignInQuery(
  searchParams: PageSearchParams,
): Promise<McpSignInQuery> {
  const query = toSearchParams(searchParams);
  if (!query.has("sig")) return { kind: "none" };

  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return { kind: "expired" };
  }
  return { kind: "valid", query };
}

export type GetMcpSignInQueryOutput = Awaited<
  ReturnType<typeof getMcpSignInQuery>
>;
