/**
 * The widget API's HTTP boundary for the widget config: the shared Widget
 * access check resolves the Project, matches the Allowed origins and charges
 * the rate limit, so the `_services/` function below stays
 * transport-agnostic. No Reviewer token is required: the config is read by the
 * embedding page before anyone identifies.
 */

import { requireWidgetProject } from "@/app/_domains/project/_services/widget-access";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { widgetAccessRefusedResponse } from "../../feedback/_helpers/widget-error-response";
import { getWidgetConfig } from "./_services/get-widget-config";

export async function GET(req: NextRequest) {
  const access = await requireWidgetProject(req.headers, "read");
  if (!access.ok) return widgetAccessRefusedResponse(access.refusal);
  const { project } = access;

  const config = await getWidgetConfig({
    organizationId: project.organizationId,
    widgetConfig: project.widgetConfig,
  });

  return NextResponse.json(config);
}
