import type { VisitorAccess, WidgetConfig } from "@fasterfixes/core";
import { describe, expect, it, vi } from "vitest";

import { resolveIdentity, resolveWidgetStart } from "./visibility.js";

const olderServer: WidgetConfig = { enabled: true, branding: false };

function config(
  reviewer: WidgetConfig["reviewer"],
  openOrigin: boolean,
): WidgetConfig {
  return { enabled: true, branding: false, openOrigin, reviewer };
}

describe("resolveIdentity", () => {
  it.each([
    ["an accepted token, on an Open origin", "tok", config("accepted", true)],
    ["an accepted token, elsewhere", "tok", config("accepted", false)],
    ["a token, from an older server", "tok", olderServer],
  ])("mounts that Reviewer with %s", (_case, token, given) => {
    expect(resolveIdentity(token, given)).toEqual({ reviewerToken: "tok" });
  });

  it.each([
    ["no token", null],
    ["an unknown token", "tok"],
  ])("mounts a visitor with %s on an Open origin", (_case, token) => {
    expect(resolveIdentity(token, config("unknown", true))).toEqual({
      reviewerToken: null,
    });
  });

  it.each([
    ["no token, elsewhere", null, config("unknown", false)],
    ["no token, from an older server", null, olderServer],
    ["an unknown token, elsewhere", "tok", config("unknown", false)],
    [
      "a deactivated token, on an Open origin",
      "tok",
      config("deactivated", true),
    ],
    ["a deactivated token, elsewhere", "tok", config("deactivated", false)],
    [
      "a disabled Widget",
      "tok",
      { ...config("accepted", true), enabled: false },
    ],
    ["no config", "tok", null],
  ])("mounts nothing with %s", (_case, token, given) => {
    expect(resolveIdentity(token, given)).toBeNull();
  });
});

function fakeClient({
  config: given = olderServer,
  access = { open: false },
}: { config?: WidgetConfig; access?: VisitorAccess | Error } = {}) {
  return {
    getConfig: vi.fn(async () => given),
    getVisitorAccess: vi.fn(async () => {
      if (access instanceof Error) throw access;
      return access;
    }),
  };
}

describe("resolveWidgetStart", () => {
  it("asks only the visitor operation without a token", async () => {
    const client = fakeClient();

    await expect(resolveWidgetStart(client, null)).resolves.toBeNull();

    expect(client.getVisitorAccess).toHaveBeenCalledOnce();
    expect(client.getConfig).not.toHaveBeenCalled();
  });

  it("mounts a visitor when the origin is open", async () => {
    const open = config("unknown", true);
    const client = fakeClient({ access: { open: true, config: open } });

    await expect(resolveWidgetStart(client, null)).resolves.toEqual({
      config: open,
      reviewerToken: null,
    });
  });

  it("mounts nothing when the server is older than the visitor operation", async () => {
    const client = fakeClient({ access: new Error("404") });

    await expect(resolveWidgetStart(client, null)).resolves.toBeNull();
  });

  it("mounts nothing without a token for a client injected before Open origins", async () => {
    const getConfig = vi.fn(async () => olderServer);

    await expect(resolveWidgetStart({ getConfig }, null)).resolves.toBeNull();
    expect(getConfig).not.toHaveBeenCalled();
  });

  it("asks the config with the token, and never the visitor operation", async () => {
    const given = config("accepted", false);
    const client = fakeClient({ config: given });

    await expect(resolveWidgetStart(client, "tok")).resolves.toEqual({
      config: given,
      reviewerToken: "tok",
    });
    expect(client.getConfig).toHaveBeenCalledWith("tok");
    expect(client.getVisitorAccess).not.toHaveBeenCalled();
  });

  it("mounts a visitor without the token the server does not know", async () => {
    const client = fakeClient({ config: config("unknown", true) });

    await expect(resolveWidgetStart(client, "tok")).resolves.toMatchObject({
      reviewerToken: null,
    });
  });

  it("mounts nothing when the config request fails", async () => {
    const client = {
      getConfig: vi.fn(async (): Promise<WidgetConfig> => {
        throw new Error("network");
      }),
    };

    await expect(resolveWidgetStart(client, "tok")).resolves.toBeNull();
  });
});
