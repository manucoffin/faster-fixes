import { API_V2_TAGS } from "./create-api-v2-route";

export const OPENAPI_DOCUMENT_PATH = "/openapi.json";

/** The document's fixed part; the paths and schemas come from the routes. */
export const OPENAPI_DOCUMENT_CONFIG = {
  openapi: "3.1.0",
  info: {
    title: "Faster Fixes API",
    version: "2",
    description:
      "The public API of Faster Fixes, version 2. Every request authenticates with an API token created in the dashboard.",
  },
  tags: [...API_V2_TAGS],
};

/**
 * Where the versioned copy of the document lives, relative to the web app.
 * `pnpm --filter web openapi:generate` rewrites it.
 */
export const OPENAPI_COPY_PATH = "openapi/v2.json";
