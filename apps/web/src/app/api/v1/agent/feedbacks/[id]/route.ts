/**
 * The agent API's HTTP boundary (ADR 0012, migration step 4): agent auth,
 * parsing, transport codes and the `DomainError` mapping live here, so the
 * `_services/` function below stays transport-agnostic.
 */

import {
  toLegacyFeedbackDescription,
  toLegacyFeedbackStatus,
} from "@/app/_domains/feedback";
import { formatFeedbackAsMarkdown } from "@/app/_domains/feedback/_helpers/format-feedback-markdown";
import { getFeedback } from "@/app/_domains/feedback/_services/get-feedback";
import { domainErrorResponse } from "@/server/errors/http-response";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { agentError } from "../../_helpers/agent-error";
import { isAuthFailure } from "../../_helpers/is-auth-failure";
import {
  FeedbackIdSchema,
  GetFeedbackQuerySchema,
} from "../../_services/agent.schema";
import { requireAgentAuth } from "../../_services/require-agent-auth";
import { withApiV1Deprecation } from "../../_helpers/with-api-v1-deprecation";

type RouteContext = { params: Promise<{ id: string }> };

async function getFeedbackV1(req: NextRequest, context: RouteContext) {
  const auth = await requireAgentAuth(
    req.headers.get("authorization"),
    "feedbacks:read",
    "read",
  );
  if (isAuthFailure(auth)) return auth;
  const agentToken = auth;

  const { id } = await context.params;
  const idParsed = FeedbackIdSchema.safeParse(id);
  if (!idParsed.success) {
    return agentError("Invalid feedback ID", "VALIDATION_ERROR", 422);
  }

  const parsed = GetFeedbackQuerySchema.safeParse({
    format: req.nextUrl.searchParams.get("format") ?? undefined,
  });
  if (!parsed.success) {
    return agentError("Validation failed", "VALIDATION_ERROR", 422);
  }

  try {
    const {
      item: domainItem,
      videoTitle,
      instanceTranscribes,
      narratedRecordingRemoved,
    } = await getFeedback({
      feedbackId: idParsed.data,
      projectIds: agentToken.projects.map(({ id }) => id),
    });
    const item = {
      ...domainItem,
      status: toLegacyFeedbackStatus(domainItem.status),
    };

    console.info(
      `[agent-api] feedbacks:get tokenId=${agentToken.id} feedbackId=${item.id}`,
    );

    if (parsed.data.format === "markdown") {
      return new NextResponse(
        formatFeedbackAsMarkdown({
          ...item,
          videoTitle,
          instanceTranscribes,
          narratedRecordingRemoved,
        }),
        {
          status: 200,
          headers: { "Content-Type": "text/markdown; charset=utf-8" },
        },
      );
    }

    return NextResponse.json(toLegacyFeedbackDescription(item));
  } catch (error) {
    const response = domainErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}

export const GET = withApiV1Deprecation(getFeedbackV1);
