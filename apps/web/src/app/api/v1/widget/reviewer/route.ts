/**
 * The widget API's Reviewer creation on an Open origin: a browser with no
 * Reviewer token becomes a Reviewer from the secret it made, sent in
 * `X-Reviewer-Token`, and the name given in the form of its first Feedback.
 * The shared Widget access check resolves the Project and tells whether the
 * origin is open; the `_services/` function below creates the Reviewer, and
 * charges the creation to the Open origin's limits once it knows the secret
 * is new, so the refusals keep their published order and a secret already
 * known costs nothing.
 */

import {
  createOpenOriginReviewer,
  type OpenOriginReviewerRefusal,
} from "@/app/_domains/project/_services/create-open-origin-reviewer";
import { chargeOpenOriginCounter } from "@/app/_domains/project/_services/charge-open-origin-counter";
import { requireWidgetOpenOrigin } from "@/app/_domains/project/_services/widget-access";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { widgetAccessRefusedResponse } from "../../feedback/_helpers/widget-error-response";

const REFUSALS = {
  reviewer_deactivated: { error: "Invalid reviewer token", status: 403 },
  invalid_secret: { error: "Invalid reviewer token", status: 400 },
  invalid_name: {
    error: "Enter a name of 1 to 50 characters.",
    status: 422,
  },
  rate_limited: { error: "Rate limit exceeded. Try again later.", status: 429 },
} as const satisfies Record<
  OpenOriginReviewerRefusal,
  { error: string; status: number }
>;

// POST /api/v1/widget/reviewer — become a Reviewer on an Open origin
export async function POST(req: NextRequest) {
  const access = await requireWidgetOpenOrigin(req.headers);
  if (!access.ok) return widgetAccessRefusedResponse(access.refusal);

  const result = await createOpenOriginReviewer({
    projectId: access.project.id,
    secret: req.headers.get("x-reviewer-token"),
    body: await req.json().catch(() => null),
    chargeCreation: () =>
      chargeOpenOriginCounter("create", {
        headers: req.headers,
        projectId: access.project.id,
      }),
  });

  if (!result.ok) {
    const { error, status } = REFUSALS[result.refusal];
    return NextResponse.json({ error }, { status });
  }

  return NextResponse.json(
    { reviewer: result.reviewer },
    { status: result.created ? 201 : 200 },
  );
}
