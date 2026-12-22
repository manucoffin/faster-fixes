import { describe, expect, it } from "vitest";

import { domainRefusalMessage } from "./origin-refusal-message";

describe("domainRefusalMessage", () => {
  it("names each stored entry that refuses the domain, and its list", () => {
    expect(
      domainRefusalMessage([
        {
          field: "extraOrigins",
          index: 0,
          entry: "staging.acme.com",
          reason: "covered_by_domain",
        },
        {
          field: "openOrigins",
          index: 1,
          entry: "preview.old.com",
          reason: "outside_allowed_origins",
        },
      ]),
    ).toBe(
      "This domain conflicts with the extra origin staging.acme.com. Remove it from the extra origins first. This domain does not cover the open origin preview.old.com. Remove it from the open origins first.",
    );
  });
});
