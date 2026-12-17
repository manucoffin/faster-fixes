/**
 * The widget API's HTTP boundary for the widget config: the shared Widget
 * access check resolves the Project, matches the Allowed origins and charges
 * the rate limit, so the `_services/` function below stays
 * transport-agnostic. No Reviewer token is required: the config is read by the
 * embedding page before anyone identifies. When one is sent, the answer says
 * what it is worth on this origin, so the Widget knows what to mount.
 */

import {
  readWidgetCaller,
  requireWidgetProject,
} from "@/app/_domains/project/_services/widget-access";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { widgetAccessRefusedResponse } from "../../feedback/_helpers/widget-error-response";
import { getWidgetConfig } from "./_services/get-widget-config";

export async function GET(req: NextRequest) {
  const access = await requireWidgetProject(req.headers, "read");
  if (!access.ok) return widgetAccessRefusedResponse(access.refusal);
  const { project } = access;

  const [config, caller] = await Promise.all([
    getWidgetConfig({
      organizationId: project.organizationId,
      widgetConfig: project.widgetConfig,
    }),
    readWidgetCaller(req.headers, project),
  ]);

  return NextResponse.json({
    ...config,
    openOrigin: caller.openOrigin,
    // Shared review is told on an Open origin only, where a visitor's form
    // says who reads.
    ...(caller.openOrigin ? { sharedReview: project.sharedReview } : {}),
    reviewer: caller.reviewer,
  });
}
