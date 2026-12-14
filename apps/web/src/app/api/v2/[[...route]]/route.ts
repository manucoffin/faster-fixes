import { apiV2App } from "@/server/api-v2/app";

export const runtime = "nodejs";

const handle = (request: Request) => apiV2App.fetch(request);

export {
  handle as DELETE,
  handle as GET,
  handle as HEAD,
  handle as OPTIONS,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
