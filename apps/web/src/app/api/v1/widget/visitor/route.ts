/**
 * The widget API's visitor operation: what the Widget asks on every page load
 * when the browser holds no Reviewer token. The Project comes in the query and
 * no custom header is read, so the browser sends no preflight, and the answer
 * is always a `200`, so no visitor's console shows an error. It charges no
 * counter: every page of every site on a recent Widget sends it.
 */

import { findWidgetVisitorProject } from "@/app/_domains/project/_services/widget-access";
import { readRequestOrigin } from "@/app/_domains/project/_helpers/is-allowed-origin";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getWidgetConfig } from "../config/_services/get-widget-config";

// A closed answer may be kept five minutes, so a site with nothing open sends
// one request per page load at most; an open one is never kept, so closing is
// seen at the next page load. The answer depends on the page's origin.
const CLOSED_CACHE_CONTROL = "private, max-age=300";
const OPEN_CACHE_CONTROL = "no-store";

// GET /api/v1/widget/visitor?project=… — whether a visitor may give Feedback
export async function GET(req: NextRequest) {
  const project = await findWidgetVisitorProject(
    req.nextUrl.searchParams.get("project"),
    readRequestOrigin(req.headers),
  );

  if (!project) {
    return NextResponse.json(
      { open: false },
      { headers: { "Cache-Control": CLOSED_CACHE_CONTROL, Vary: "Origin" } },
    );
  }

  const config = await getWidgetConfig({
    organizationId: project.organizationId,
    widgetConfig: project.widgetConfig,
  });

  return NextResponse.json(
    {
      open: true,
      config: {
        ...config,
        openOrigin: true,
        sharedReview: project.sharedReview,
        reviewer: "unknown",
      },
    },
    { headers: { "Cache-Control": OPEN_CACHE_CONTROL, Vary: "Origin" } },
  );
}
