import { createApiV2App } from "./create-api-v2-app";
import { getTokenRoute, serializeToken } from "./routes/get-token-route";

/** API v2 (ADR-0035, ADR-0036): every route under `/api/v2`. */
export const apiV2App = createApiV2App();

apiV2App.openapi(getTokenRoute, (c) =>
  c.json(serializeToken(c.get("apiToken")), 200),
);
