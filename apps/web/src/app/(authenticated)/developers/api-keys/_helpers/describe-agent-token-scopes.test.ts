import { describe, expect, it } from "vitest";
import { API_TOKEN_SCOPES } from "../../_services/create-agent-token.schema";
import { describeAgentTokenScopes } from "./describe-agent-token-scopes";

const READ_SCOPES = API_TOKEN_SCOPES.filter((scope) => scope.endsWith(":read"));

describe("describeAgentTokenScopes", () => {
  it("says full access when every offered scope is held, in any order", () => {
    expect(describeAgentTokenScopes([...API_TOKEN_SCOPES].reverse())).toEqual([
      "Full access",
    ]);
  });

  it("does not say full access when one scope is missing", () => {
    expect(
      describeAgentTokenScopes(
        API_TOKEN_SCOPES.filter((scope) => scope !== "comments:reply"),
      ),
    ).toEqual([
      "Read and write: Feedback, Projects, Reviewers, Webhooks, Comments",
    ]);
  });

  it("says read-only access when every read scope and nothing else is held", () => {
    expect(describeAgentTokenScopes(READ_SCOPES)).toEqual(["Read-only access"]);
  });

  it("does not say read-only access when a write is held beside every read", () => {
    expect(
      describeAgentTokenScopes([...READ_SCOPES, "feedbacks:write"]),
    ).toEqual([
      "Read and write: Feedback",
      "Read: Projects, Reviewers, Webhooks, Comments",
    ]);
  });

  it("names the resource of a single read scope", () => {
    expect(describeAgentTokenScopes(["feedbacks:read"])).toEqual([
      "Read: Feedback",
    ]);
  });

  it("keeps a write held without its read apart, and names replies", () => {
    expect(
      describeAgentTokenScopes([
        "projects:read",
        "comments:write",
        "comments:reply",
      ]),
    ).toEqual(["Read: Projects", "Write: Comments", "Reply to comments"]);
  });

  it("names the legacy scopes older tokens still hold", () => {
    expect(
      describeAgentTokenScopes([
        "feedbacks:read",
        "feedbacks:update_status",
        "feedbacks:create",
      ]),
    ).toEqual(["Read: Feedback", "Update feedback status", "Create feedback"]);
  });
});
