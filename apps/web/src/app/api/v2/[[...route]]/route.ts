import { probeApp } from "@/server/api-probe/app";

const handle = (request: Request) => probeApp.fetch(request);

export {
  handle as DELETE,
  handle as GET,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
