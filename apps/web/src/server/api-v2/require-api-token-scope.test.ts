import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  apiV2Request,
  codeOf,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "./api-v2-test-doubles";

vi.mock("@workspace/db", () => import("./api-v2-prisma-test-doubles"));

const send = vi.fn();
vi.mock("@/app/_domains/webhooks/_services/send-webhook-attempt", () => ({
  sendWebhookAttempt: send,
}));

const { apiV2App } = await import("./app");

const report = {
  reviewer: "reviewer_1",
  description: "The save button does nothing.",
  page_url: "https://client.test/settings",
};
const endpoint = {
  url: "https://hooks.example.com/ff",
  event_types: ["feedback.created", "comment.created"],
  projects: null,
};
const COMMENT = "/feedbacks/feedback_1/comments/comment_1";
const ENDPOINT = "/webhook_endpoints/mine";

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  send.mockClear();
});

/** The tables and raw queries of the fake database a request reached. */
function touchedModels() {
  return Object.entries(apiV2Prisma)
    .filter(([, model]) =>
      [model, ...Object.values(model)].some(
        (method) => vi.isMockFunction(method) && method.mock.calls.length > 0,
      ),
    )
    .map(([name]) => name);
}

async function expectRefusal(
  method: string,
  path: string,
  body: unknown,
  code: string,
) {
  const response = await apiV2App.request(apiV2Request(path, { method, body }));

  expect(response.status).toBe(403);
  expect(await codeOf(response)).toBe(code);
  // Authentication and the request budget only: no row of the operation is
  // read or written, so the refusal comes before any lookup.
  expect(touchedModels()).toEqual(["agentToken", "subscription", "$queryRaw"]);
  expect(send).not.toHaveBeenCalled();
}

describe("a token without the scope of the operation", () => {
  it.each<[string, string, string[], unknown?]>([
    ["GET", "/activity", ["comments:read"]],
    ["GET", "/feedbacks", ["feedbacks:write"]],
    ["POST", "/feedbacks", ["feedbacks:create"], report],
    ["GET", "/feedbacks/feedback_1/comments", ["feedbacks:read"]],
    ["GET", COMMENT, ["feedbacks:read", "comments:write"]],
    ["PATCH", COMMENT, ["comments:read"], { body: "Rewritten." }],
    ["DELETE", COMMENT, ["comments:read", "comments:reply"]],
    ["GET", "/labels", ["projects:read"]],
    ["POST", "/labels", ["feedbacks:read"], { name: "Copy" }],
    ["GET", "/labels/label_bug", ["projects:read"]],
    ["PATCH", "/labels/label_bug", ["feedbacks:read"], { color: "teal" }],
    ["DELETE", "/labels/label_bug", ["feedbacks:read"]],
    ["GET", "/members", ["projects:read"]],
    ["GET", "/projects", ["feedbacks:read", "projects:write"]],
    [
      "POST",
      "/projects",
      ["projects:read"],
      { name: "Site", domain: "acme.com" },
    ],
    ["GET", "/projects/project_1", ["projects:write"]],
    ["PATCH", "/projects/project_1", ["projects:read"], { name: "Shop" }],
    ["DELETE", "/projects/project_1", ["projects:read"]],
    ["GET", "/reviewers", ["reviewers:write"]],
    [
      "POST",
      "/reviewers",
      ["reviewers:read"],
      { project: PROJECT_ID, name: "Dana" },
    ],
    ["GET", "/reviewers/reviewer_1", ["reviewers:write"]],
    ["PATCH", "/reviewers/reviewer_1", ["reviewers:read"], { name: "Dana" }],
    ["POST", "/reviewers/reviewer_1/invite", ["reviewers:read"]],
    ["POST", "/reviewers/reviewer_1/link", ["reviewers:read"]],
    ["GET", "/videos", ["feedbacks:write"]],
    ["GET", "/videos/video_1", ["feedbacks:write"]],
    ["GET", "/webhook_endpoints", ["webhooks:write"]],
    ["POST", "/webhook_endpoints", ["webhooks:read"], endpoint],
    ["GET", ENDPOINT, ["feedbacks:read"]],
    ["PATCH", ENDPOINT, ["webhooks:read"], { description: "Dashboard" }],
    ["DELETE", ENDPOINT, ["webhooks:read"]],
    ["GET", `${ENDPOINT}/signing_secret`, ["webhooks:read"]],
    ["POST", `${ENDPOINT}/signing_secret/rotate`, ["webhooks:read"]],
    ["DELETE", `${ENDPOINT}/signing_secret/previous`, ["webhooks:read"]],
    ["POST", `${ENDPOINT}/test`, ["webhooks:read"]],
    ["GET", `${ENDPOINT}/deliveries`, ["feedbacks:read"]],
    ["GET", `${ENDPOINT}/deliveries/d1`, ["feedbacks:read"]],
    ["POST", `${ENDPOINT}/deliveries/d1/redeliver`, ["webhooks:read"]],
  ])("is refused on %s %s with only %j", async (method, path, scopes, body) => {
    seedApiTokenScopes(scopes);

    await expectRefusal(method, path, body, "insufficient_scope");
  });
});

describe("a token restricted to some Projects", () => {
  it.each<[string, string, string, unknown?]>([
    ["POST", "/labels", "feedbacks:write", { name: "Copy" }],
    ["PATCH", "/labels/label_bug", "feedbacks:write", { color: "teal" }],
    ["DELETE", "/labels/label_bug", "feedbacks:write"],
    [
      "POST",
      "/projects",
      "projects:write",
      { name: "Site", domain: "acme.com" },
    ],
    ["GET", "/webhook_endpoints", "webhooks:read"],
    ["POST", "/webhook_endpoints", "webhooks:write", endpoint],
    ["GET", ENDPOINT, "webhooks:read"],
    ["PATCH", ENDPOINT, "webhooks:write", { description: "Dashboard" }],
    ["DELETE", ENDPOINT, "webhooks:write"],
    ["GET", `${ENDPOINT}/signing_secret`, "webhooks:write"],
    ["POST", `${ENDPOINT}/signing_secret/rotate`, "webhooks:write"],
    ["DELETE", `${ENDPOINT}/signing_secret/previous`, "webhooks:write"],
    ["POST", `${ENDPOINT}/test`, "webhooks:write"],
    ["GET", `${ENDPOINT}/deliveries`, "webhooks:read"],
    ["GET", `${ENDPOINT}/deliveries/d1`, "webhooks:read"],
    ["POST", `${ENDPOINT}/deliveries/d1/redeliver`, "webhooks:write"],
  ])("is refused on %s %s", async (method, path, scope, body) => {
    seedApiTokenScopes([scope], [PROJECT_ID]);

    await expectRefusal(method, path, body, "full_project_coverage_required");
  });
});
