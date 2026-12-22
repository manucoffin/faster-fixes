import type { Document } from "fumadocs-openapi";
import { createOpenAPI } from "fumadocs-openapi/server";

import v2Document from "../../../openapi/v2.json";

/**
 * The OpenAPI documents the API reference is generated from: the versioned
 * copy of v2, imported so the production bundle carries it. No `proxyUrl`:
 * docs and API share an origin, so the playground calls the API directly.
 */
export const openapi = createOpenAPI({
  input: {
    v2: {
      // JSON imports widen string literals (`"3.1.0"`) to `string`.
      ...(v2Document as Document),
      // The contract declares no server, so the examples and the playground
      // would fall back to example.com. `/` is the origin serving the docs, a
      // cloud or self-hosted instance alike.
      servers: [{ url: "/", description: "This instance" }],
    },
  },
});
