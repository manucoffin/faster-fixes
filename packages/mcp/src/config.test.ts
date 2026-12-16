import { describe, expect, it } from "vitest";

import { DEFAULT_BASE_URL, mcpUrl, readConfig } from "./config";

describe("readConfig", () => {
  it("stops with one sentence when the token is missing", () => {
    expect(readConfig({})).toEqual({
      error: expect.stringMatching(/^FASTER_FIXES_TOKEN is not set\./),
    });
    expect(readConfig({ FASTER_FIXES_TOKEN: "  " })).toHaveProperty("error");
  });

  it("reads an unchanged 0.x configuration", () => {
    expect(
      readConfig({
        FASTER_FIXES_TOKEN: "ff_agent_abc",
        FASTER_FIXES_PROJECT: "proj_xyz",
      }),
    ).toEqual({
      config: {
        token: "ff_agent_abc",
        project: "proj_xyz",
        baseUrl: DEFAULT_BASE_URL,
      },
    });
  });

  it("leaves the Project optional", () => {
    expect(readConfig({ FASTER_FIXES_TOKEN: "ff_agent_abc" })).toMatchObject({
      config: { project: undefined },
    });
  });
});

describe("mcpUrl", () => {
  it.each([
    ["https://ff.example.com", "https://ff.example.com/api/mcp"],
    ["https://ff.example.com/", "https://ff.example.com/api/mcp"],
    ["https://example.com/ff", "https://example.com/ff/api/mcp"],
  ])("appends /api/mcp to %s", (baseUrl, expected) => {
    expect(mcpUrl({ token: "t", project: undefined, baseUrl }).toString()).toBe(
      expected,
    );
  });

  it("sends the default Project as a query parameter", () => {
    expect(
      mcpUrl({
        token: "t",
        project: "proj_xyz",
        baseUrl: "https://ff.example.com",
      }).toString(),
    ).toBe("https://ff.example.com/api/mcp?project=proj_xyz");
  });
});
