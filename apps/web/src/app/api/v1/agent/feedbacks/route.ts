/**
 * The agent API's HTTP boundary (ADR 0012, migration step 4): agent auth,
 * parsing, transport codes and the `DomainError` mapping live here, so the
 * `_services/` functions below stay transport-agnostic.
 */

import {
  toLegacyFeedbackDescription,
  toLegacyFeedbackStatus,
} from "@/app/_domains/feedback";
import { formatFeedbackListAsMarkdown } from "@/app/_domains/feedback/_helpers/format-feedback-markdown";
import { createFeedbackBatch } from "@/app/_domains/feedback/_services/create-feedback-batch";
import { NotFoundError } from "@/server/errors/domain-errors";
import { domainErrorResponse } from "@/server/errors/http-response";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { agentError } from "../_helpers/agent-error";
import {
  CreateFeedbacksSchema,
  ListFeedbacksQuerySchema,
} from "../_services/agent.schema";
import { isAuthFailure } from "../_helpers/is-auth-failure";
import { requireAgentAuth } from "../_services/require-agent-auth";
import { resolveProjectId } from "../_helpers/resolve-project-id";
import { listFeedbacks } from "./_services/list-feedbacks";
import { withApiV1Deprecation } from "../_helpers/with-api-v1-deprecation";

async function listFeedbacksV1(req: NextRequest) {
  const auth = await requireAgentAuth(
    req.headers.get("authorization"),
    "feedbacks:read",
    "read",
  );
  if (isAuthFailure(auth)) return auth;
  const agentToken = auth;

  const { searchParams } = req.nextUrl;

  if (searchParams.has("video") && searchParams.has("page_url")) {
    return agentError(
      "The video and page_url filters cannot be combined",
      "VALIDATION_ERROR",
      400,
    );
  }

  const parsed = ListFeedbacksQuerySchema.safeParse({
    status: searchParams.get("status") ?? undefined,
    page_url: searchParams.get("page_url") ?? undefined,
    video: searchParams.get("video") ?? undefined,
    project: searchParams.get("project") ?? undefined,
    format: searchParams.get("format") ?? undefined,
  });

  if (!parsed.success) {
    return agentError("Validation failed", "VALIDATION_ERROR", 422);
  }

  const { status, page_url, video: videoId, project, format } = parsed.data;

  try {
    const {
      projectId,
      video,
      items: domainItems,
    } = await listFeedbacks({
      project,
      coveredProjects: agentToken.projects,
      status,
      pageUrl: page_url,
      videoId,
    });

    const items = domainItems.map((item) => ({
      ...item,
      status: toLegacyFeedbackStatus(item.status),
    }));

    console.info(
      `[agent-api] feedbacks:list tokenId=${agentToken.id} project=${projectId} count=${items.length}`,
    );

    if (format === "markdown") {
      return new NextResponse(formatFeedbackListAsMarkdown(items), {
        status: 200,
        headers: { "Content-Type": "text/markdown; charset=utf-8" },
      });
    }

    return NextResponse.json({
      ...(video ? { video } : {}),
      feedbacks: items.map(
        ({ videoTitle, narratedRecordingRemoved, ...item }) =>
          toLegacyFeedbackDescription(item),
      ),
      count: items.length,
    });
  } catch (error) {
    const response = domainErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}

async function createFeedbacksV1(req: NextRequest) {
  const auth = await requireAgentAuth(
    req.headers.get("authorization"),
    "feedbacks:create",
    "write",
  );
  if (isAuthFailure(auth)) return auth;
  const agentToken = auth;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return agentError("Invalid JSON body", "VALIDATION_ERROR", 422);
  }

  const parsed = CreateFeedbacksSchema.safeParse(body);
  if (!parsed.success) {
    return agentError("Validation failed", "VALIDATION_ERROR", 422);
  }

  const { project, reviewer_name, source, feedbacks } = parsed.data;

  try {
    // v1 accepts a Project's public id as well as its internal id.
    const projectId = resolveProjectId(project, agentToken.projects);
    if (!projectId) {
      // No period: this copy is the published agent API contract.
      throw new NotFoundError("Project not found");
    }

    const result = await createFeedbackBatch({
      projectId,
      projectIds: agentToken.projects.map((covered) => covered.id),
      organizationId: agentToken.organizationId,
      apiToken: { id: agentToken.id, name: agentToken.name },
      reviewerName: reviewer_name,
      source,
      items: feedbacks,
    });

    // A plan limit is a transport concern here, not a domain error: the body
    // carries the counters the caller needs to split the batch or upgrade.
    if (result.limitExceeded) {
      return agentError(
        "Feedback limit would be exceeded by this batch.",
        "RESOURCE_LIMIT_EXCEEDED",
        403,
        {
          extra: {
            current: result.current,
            limit: result.limit,
            requested: result.requested,
          },
        },
      );
    }

    console.info(
      `[agent-api] feedbacks:create tokenId=${agentToken.id} project=${result.projectId} count=${result.feedbacks.length} source=${source ?? "n/a"} reviewer=${result.reviewer.id}`,
    );

    return NextResponse.json(
      {
        created: result.feedbacks.length,
        feedbacks: result.feedbacks.map((feedback) => ({
          ...toLegacyFeedbackDescription(feedback),
          status: toLegacyFeedbackStatus(feedback.status),
        })),
        reviewer: result.reviewer,
        atLimit: result.atLimit,
      },
      { status: 201 },
    );
  } catch (error) {
    const response = domainErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}

export const GET = withApiV1Deprecation(listFeedbacksV1);
export const POST = withApiV1Deprecation(createFeedbacksV1);
