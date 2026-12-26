import { describe, expect, it } from "vitest";
import { omitSignInErrorParams } from "./omit-sign-in-error-params";

describe("omitSignInErrorParams", () => {
  it("gives back the query as it was before the failed sign-in", () => {
    const query = { client_id: "client", ba_param: ["client_id"], sig: "abc" };

    expect(
      omitSignInErrorParams({
        ...query,
        error: "access_denied",
        error_description: "The user has denied access.",
      }),
    ).toEqual(query);
  });

  it("leaves a query with no error untouched", () => {
    expect(omitSignInErrorParams({ nextUrl: "/inbox" })).toEqual({
      nextUrl: "/inbox",
    });
  });
});
