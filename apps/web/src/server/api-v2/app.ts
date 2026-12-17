import { createApiV2App } from "./create-api-v2-app";
import {
  completeAttachmentRoute,
  finishAttachment,
} from "./routes/complete-attachment-route";
import {
  attachmentLocation,
  createAttachmentRoute,
  reserveAttachment,
} from "./routes/create-attachment-route";
import { serializeActivityEntry } from "./routes/activity-schema";
import { serializeComment } from "./routes/comment-schema";
import {
  commentLocation,
  createCommentRoute,
  postComment,
} from "./routes/create-comment-route";
import {
  createFeedbackRoute,
  feedbackLocation,
  postFeedback,
} from "./routes/create-feedback-route";
import {
  createFeedbackBatchRoute,
  importFeedbackBatch,
} from "./routes/create-feedback-batch-route";
import {
  formatFeedbackPageMarkdown,
  MARKDOWN_CONTENT_TYPE,
} from "./routes/feedback-markdown";
import { feedbackSerializerFor } from "./routes/feedback-schema";
import {
  deleteAttachmentRoute,
  removeAttachment,
} from "./routes/delete-attachment-route";
import {
  deleteCommentRoute,
  removeComment,
} from "./routes/delete-comment-route";
import {
  getAttachmentRoute,
  readAttachment,
} from "./routes/get-attachment-route";
import { getCommentRoute, readComment } from "./routes/get-comment-route";
import {
  getFeedbackRoute,
  readFeedback,
  readFeedbackMarkdown,
} from "./routes/get-feedback-route";
import {
  getOrganizationRoute,
  readOrganization,
} from "./routes/get-organization-route";
import { getTokenRoute, serializeToken } from "./routes/get-token-route";
import {
  createProjectRoute,
  postProject,
  projectLocation,
} from "./routes/create-project-route";
import {
  deleteProjectRoute,
  removeProject,
} from "./routes/delete-project-route";
import {
  deleteReviewerRoute,
  removeReviewer,
} from "./routes/delete-reviewer-route";
import { getProjectRoute, readProject } from "./routes/get-project-route";
import {
  createReviewerRoute,
  postReviewer,
  reviewerLocation,
} from "./routes/create-reviewer-route";
import {
  createReviewerInviteRoute,
  postReviewerInvite,
} from "./routes/create-reviewer-invite-route";
import {
  createReviewerLinkRoute,
  postReviewerLink,
} from "./routes/create-reviewer-link-route";
import { getReviewerRoute, readReviewer } from "./routes/get-reviewer-route";
import { getLabelRoute, readLabel } from "./routes/get-label-route";
import {
  createLabelRoute,
  labelLocation,
  postLabel,
} from "./routes/create-label-route";
import { deleteLabelRoute, removeLabel } from "./routes/delete-label-route";
import { serializeLabel } from "./routes/label-schema";
import { listLabelsRoute, readLabelPage } from "./routes/list-labels-route";
import { patchLabel, updateLabelRoute } from "./routes/update-label-route";
import { getVideoRoute, readVideo } from "./routes/get-video-route";
import {
  listActivityRoute,
  readActivityPage,
} from "./routes/list-activity-route";
import {
  listCommentsRoute,
  readCommentPage,
} from "./routes/list-comments-route";
import {
  listFeedbacksRoute,
  readFeedbackPage,
} from "./routes/list-feedbacks-route";
import {
  listMembersRoute,
  readMemberPage,
  serializeMember,
} from "./routes/list-members-route";
import {
  listProjectsRoute,
  readProjectPage,
} from "./routes/list-projects-route";
import {
  listReviewersRoute,
  readReviewerPage,
} from "./routes/list-reviewers-route";
import { listVideosRoute, readVideoPage } from "./routes/list-videos-route";
import { serializeProject } from "./routes/project-schema";
import { reviewerSerializerFor } from "./routes/reviewer-schema";
import {
  patchProject,
  updateProjectRoute,
} from "./routes/update-project-route";
import {
  patchFeedback,
  updateFeedbackRoute,
} from "./routes/update-feedback-route";
import {
  patchComment,
  updateCommentRoute,
} from "./routes/update-comment-route";
import {
  patchReviewer,
  updateReviewerRoute,
} from "./routes/update-reviewer-route";
import { serializeVideo } from "./routes/video-schema";
import {
  getWebhookEndpointRoute,
  readWebhookEndpoint,
} from "./routes/get-webhook-endpoint-route";
import {
  listWebhookEndpointsRoute,
  readWebhookEndpointPage,
} from "./routes/list-webhook-endpoints-route";
import {
  createWebhookEndpointRoute,
  postWebhookEndpoint,
  webhookEndpointLocation,
} from "./routes/create-webhook-endpoint-route";
import {
  patchWebhookEndpoint,
  updateWebhookEndpointRoute,
} from "./routes/update-webhook-endpoint-route";
import {
  deleteWebhookEndpointRoute,
  removeWebhookEndpoint,
} from "./routes/delete-webhook-endpoint-route";
import {
  getWebhookSigningSecretRoute,
  readWebhookSigningSecret,
} from "./routes/get-webhook-signing-secret-route";
import {
  postWebhookSigningSecretRotation,
  rotateWebhookSigningSecretRoute,
} from "./routes/rotate-webhook-signing-secret-route";
import {
  expirePreviousWebhookSigningSecretRoute,
  removePreviousWebhookSigningSecret,
} from "./routes/expire-previous-webhook-signing-secret-route";
import {
  listWebhookDeliveriesRoute,
  readWebhookDeliveryPage,
} from "./routes/list-webhook-deliveries-route";
import {
  getWebhookDeliveryRoute,
  readWebhookDelivery,
} from "./routes/get-webhook-delivery-route";
import {
  postWebhookTestEvent,
  testWebhookEndpointRoute,
} from "./routes/send-webhook-test-event-route";
import {
  postWebhookRedelivery,
  redeliverWebhookDeliveryRoute,
} from "./routes/redeliver-webhook-delivery-route";
import { serializeWebhookEndpoint } from "./routes/webhook-endpoint-schema";

/** API v2 (ADR-0035, ADR-0036): every route under `/api/v2`. */
export const apiV2App = createApiV2App();

apiV2App.openapi(getTokenRoute, (c) =>
  c.json(serializeToken(c.get("apiToken")), 200),
);

apiV2App.openapi(getOrganizationRoute, async (c) =>
  c.json(await readOrganization(c.get("apiToken").organizationId), 200),
);

apiV2App.openapi(listProjectsRoute, async (c) => {
  const { projects, nextCursor } = await readProjectPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: projects.map(serializeProject), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getProjectRoute, async (c) => {
  const project = await readProject(c.req.valid("param").id, c.get("apiToken"));
  return c.json(serializeProject(project), 200);
});

apiV2App.openapi(createProjectRoute, async (c) => {
  const project = await postProject(c.req.valid("json"), c.get("caller"));
  return c.json(serializeProject(project), 201, {
    Location: projectLocation(project.id),
  });
});

apiV2App.openapi(updateProjectRoute, async (c) => {
  const project = await patchProject(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("caller"),
  );
  return c.json(serializeProject(project), 200);
});

apiV2App.openapi(deleteProjectRoute, async (c) => {
  await removeProject(c.req.valid("param").id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(listReviewersRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const { reviewers, nextCursor } = await readReviewerPage(
    c.req.valid("query"),
    apiToken,
  );
  return c.json(
    {
      data: reviewers.map(reviewerSerializerFor(apiToken)),
      next_cursor: nextCursor,
    },
    200,
  );
});

apiV2App.openapi(getReviewerRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const reviewer = await readReviewer(c.req.valid("param").id, apiToken);
  return c.json(reviewerSerializerFor(apiToken)(reviewer), 200);
});

apiV2App.openapi(createReviewerRoute, async (c) => {
  const reviewer = await postReviewer(c.req.valid("json"), c.get("caller"));
  return c.json(reviewer, 201, { Location: reviewerLocation(reviewer.id) });
});

apiV2App.openapi(updateReviewerRoute, async (c) => {
  const reviewer = await patchReviewer(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("caller"),
  );
  return c.json(reviewer, 200);
});

apiV2App.openapi(deleteReviewerRoute, async (c) => {
  await removeReviewer(c.req.valid("param").id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(createReviewerLinkRoute, async (c) => {
  const reviewer = await postReviewerLink(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("caller"),
  );
  return c.json(reviewer, 200);
});

apiV2App.openapi(createReviewerInviteRoute, async (c) => {
  const reviewer = await postReviewerInvite(
    c.req.valid("param").id,
    c.get("caller"),
  );
  return c.json(reviewer, 200);
});

apiV2App.openapi(listFeedbacksRoute, async (c) => {
  const query = c.req.valid("query");
  const apiToken = c.get("apiToken");
  const { feedbacks, nextCursor } = await readFeedbackPage(query, apiToken);
  if (query.format === "markdown") {
    return c.text(formatFeedbackPageMarkdown(feedbacks, nextCursor), 200, {
      "Content-Type": MARKDOWN_CONTENT_TYPE,
    });
  }
  return c.json(
    {
      data: feedbacks.map(feedbackSerializerFor(apiToken)),
      next_cursor: nextCursor,
    },
    200,
  );
});

apiV2App.openapi(getFeedbackRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const feedback = await readFeedback(c.req.valid("param").id, apiToken);
  if (c.req.valid("query").format === "markdown") {
    return c.text(await readFeedbackMarkdown(feedback, apiToken), 200, {
      "Content-Type": MARKDOWN_CONTENT_TYPE,
    });
  }
  return c.json(feedbackSerializerFor(apiToken)(feedback), 200);
});

apiV2App.openapi(updateFeedbackRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const feedback = await patchFeedback(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("caller"),
  );
  return c.json(feedbackSerializerFor(apiToken)(feedback), 200);
});

apiV2App.openapi(createFeedbackRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const feedback = await postFeedback(c.req.valid("json"), apiToken);
  return c.json(feedbackSerializerFor(apiToken)(feedback), 201, {
    Location: feedbackLocation(feedback.item.id),
  });
});

apiV2App.openapi(createFeedbackBatchRoute, async (c) => {
  const apiToken = c.get("apiToken");
  const feedbacks = await importFeedbackBatch(
    c.req.valid("json"),
    c.get("caller"),
  );
  return c.json({ data: feedbacks.map(feedbackSerializerFor(apiToken)) }, 201);
});

apiV2App.openapi(listLabelsRoute, async (c) => {
  const { labels, nextCursor } = await readLabelPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: labels.map(serializeLabel), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getLabelRoute, async (c) => {
  const label = await readLabel(c.req.valid("param").id, c.get("apiToken"));
  return c.json(serializeLabel(label), 200);
});

apiV2App.openapi(createLabelRoute, async (c) => {
  const label = await postLabel(c.req.valid("json"), c.get("apiToken"));
  return c.json(serializeLabel(label), 201, {
    Location: labelLocation(label.id),
  });
});

apiV2App.openapi(updateLabelRoute, async (c) => {
  const label = await patchLabel(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json(serializeLabel(label), 200);
});

apiV2App.openapi(deleteLabelRoute, async (c) => {
  await removeLabel(c.req.valid("param").id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(listMembersRoute, async (c) => {
  const { members, nextCursor } = await readMemberPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: members.map(serializeMember), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(listVideosRoute, async (c) => {
  const { videos, nextCursor } = await readVideoPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: videos.map(serializeVideo), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getVideoRoute, async (c) => {
  const video = await readVideo(c.req.valid("param").id, c.get("apiToken"));
  return c.json(serializeVideo(video), 200);
});

apiV2App.openapi(listCommentsRoute, async (c) => {
  const { comments, nextCursor } = await readCommentPage(
    c.req.valid("param").id,
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: comments.map(serializeComment), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getCommentRoute, async (c) => {
  const { id, comment_id } = c.req.valid("param");
  const comment = await readComment(id, comment_id, c.get("apiToken"));
  return c.json(serializeComment(comment), 200);
});

apiV2App.openapi(createCommentRoute, async (c) => {
  const { id } = c.req.valid("param");
  const comment = await postComment(id, c.req.valid("json"), c.get("caller"));
  return c.json(serializeComment(comment), 201, {
    Location: commentLocation(id, comment.id),
  });
});

apiV2App.openapi(updateCommentRoute, async (c) => {
  const { id, comment_id } = c.req.valid("param");
  const comment = await patchComment(
    id,
    comment_id,
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json(serializeComment(comment), 200);
});

apiV2App.openapi(deleteCommentRoute, async (c) => {
  const { id, comment_id } = c.req.valid("param");
  await removeComment(id, comment_id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(listActivityRoute, async (c) => {
  const { entries, nextCursor } = await readActivityPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: entries.map(serializeActivityEntry), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(createAttachmentRoute, async (c) => {
  const upload = await reserveAttachment(
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json(upload, 201, { Location: attachmentLocation(upload.id) });
});

apiV2App.openapi(completeAttachmentRoute, async (c) => {
  const attachment = await finishAttachment(
    c.req.valid("param").id,
    c.get("apiToken"),
  );
  return c.json(attachment, 200);
});

apiV2App.openapi(getAttachmentRoute, async (c) =>
  c.json(await readAttachment(c.req.valid("param").id, c.get("apiToken")), 200),
);

apiV2App.openapi(deleteAttachmentRoute, async (c) => {
  await removeAttachment(c.req.valid("param").id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(listWebhookEndpointsRoute, async (c) => {
  const { endpoints, nextCursor } = await readWebhookEndpointPage(
    c.req.valid("query"),
    c.get("apiToken"),
  );
  return c.json(
    { data: endpoints.map(serializeWebhookEndpoint), next_cursor: nextCursor },
    200,
  );
});

apiV2App.openapi(getWebhookEndpointRoute, async (c) => {
  const endpoint = await readWebhookEndpoint(
    c.req.valid("param").id,
    c.get("apiToken"),
  );
  return c.json(serializeWebhookEndpoint(endpoint), 200);
});

apiV2App.openapi(createWebhookEndpointRoute, async (c) => {
  const { endpoint, signingSecret } = await postWebhookEndpoint(
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json(
    { ...serializeWebhookEndpoint(endpoint), signing_secret: signingSecret },
    201,
    { Location: webhookEndpointLocation(endpoint.id) },
  );
});

apiV2App.openapi(updateWebhookEndpointRoute, async (c) => {
  const endpoint = await patchWebhookEndpoint(
    c.req.valid("param").id,
    c.req.valid("json"),
    c.get("apiToken"),
  );
  return c.json(serializeWebhookEndpoint(endpoint), 200);
});

apiV2App.openapi(deleteWebhookEndpointRoute, async (c) => {
  await removeWebhookEndpoint(c.req.valid("param").id, c.get("apiToken"));
  return c.body(null, 204);
});

apiV2App.openapi(getWebhookSigningSecretRoute, async (c) =>
  c.json(
    await readWebhookSigningSecret(c.req.valid("param").id, c.get("apiToken")),
    200,
  ),
);

apiV2App.openapi(rotateWebhookSigningSecretRoute, async (c) =>
  c.json(
    await postWebhookSigningSecretRotation(
      c.req.valid("param").id,
      c.get("apiToken"),
    ),
    200,
  ),
);

apiV2App.openapi(expirePreviousWebhookSigningSecretRoute, async (c) => {
  await removePreviousWebhookSigningSecret(
    c.req.valid("param").id,
    c.get("apiToken"),
  );
  return c.body(null, 204);
});

apiV2App.openapi(listWebhookDeliveriesRoute, async (c) =>
  c.json(
    await readWebhookDeliveryPage(
      c.req.valid("param").id,
      c.req.valid("query"),
      c.get("apiToken"),
    ),
    200,
  ),
);

apiV2App.openapi(getWebhookDeliveryRoute, async (c) =>
  c.json(
    await readWebhookDelivery(c.req.valid("param"), c.get("apiToken")),
    200,
  ),
);

apiV2App.openapi(testWebhookEndpointRoute, async (c) =>
  c.json(
    await postWebhookTestEvent(
      c.req.valid("param").id,
      c.req.valid("json"),
      c.get("apiToken"),
    ),
    200,
  ),
);

// Waits for the one manual Attempt, at most its 10 second timeout, outside
// the durable Delivery function.
apiV2App.openapi(redeliverWebhookDeliveryRoute, async (c) =>
  c.json(
    await postWebhookRedelivery(c.req.valid("param"), c.get("apiToken")),
    200,
  ),
);
