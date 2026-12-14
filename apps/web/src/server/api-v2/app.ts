import { createApiV2App } from "./create-api-v2-app";
import {
  createFeedbackBatchRoute,
  importFeedbackBatch,
} from "./routes/create-feedback-batch-route";
import {
  formatFeedbackMarkdown,
  formatFeedbackPageMarkdown,
  MARKDOWN_CONTENT_TYPE,
} from "./routes/feedback-markdown";
import { serializeFeedback } from "./routes/feedback-schema";
import { getFeedbackRoute, readFeedback } from "./routes/get-feedback-route";
import {
  getOrganizationRoute,
  readOrganization,
} from "./routes/get-organization-route";
import { getTokenRoute, serializeToken } from "./routes/get-token-route";
import {
  listFeedbacksRoute,
  readFeedbackPage,
} from "./routes/list-feedbacks-route";

/** API v2 (ADR-0035, ADR-0036): every route under `/api/v2`. */
export const apiV2App = createApiV2App();

apiV2App.openapi(getTokenRoute, (c) =>
  c.json(serializeToken(c.get("apiToken")), 200),
);

apiV2App.openapi(getOrganizationRoute, async (c) =>
  c.json(await readOrganization(c.get("apiToken").organizationId), 200),
);

apiV2App.openapi(listFeedbacksRoute, async (c) => {
  const query = c.req.valid("query");
  const { feedbacks, nextCursor } = await readFeedbackPage(
    query,
    c.get("apiToken"),
  );
  if (query.format === "markdown") {
    return c.text(formatFeedbackPageMarkdown(feedbacks, nextCursor), 200, {
      "Content-Type": MARKDOWN_CONTENT_TYPE,
    });
  }
  return c.json(
    { data: feedbacks.map(serializeFeedback), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getFeedbackRoute, async (c) => {
  const feedback = await readFeedback(
    c.req.valid("param").id,
    c.get("apiToken"),
  );
  if (c.req.valid("query").format === "markdown") {
    return c.text(formatFeedbackMarkdown(feedback), 200, {
      "Content-Type": MARKDOWN_CONTENT_TYPE,
    });
  }
  return c.json(serializeFeedback(feedback), 200);
});

apiV2App.openapi(createFeedbackBatchRoute, async (c) => {
  const feedbacks = await importFeedbackBatch(
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json({ data: feedbacks.map(serializeFeedback) }, 201);
});
