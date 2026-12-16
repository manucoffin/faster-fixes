import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { InstanceRefusedError } from "./instance";
import {
  bridgeInstance,
  connectToBridge,
  INSTANCE_INSTRUCTIONS,
  LEGACY_TOOLS,
  requests,
  type StubInstance,
} from "./testing/bridge-harness";

const closers: Array<() => Promise<void>> = [];

async function connect(...args: Parameters<typeof connectToBridge>) {
  const connection = await connectToBridge(...args);
  closers.push(connection.close);
  return connection.client;
}

beforeEach(() => {
  requests.length = 0;
});

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

function texts(result: Awaited<ReturnType<typeof callTool>>) {
  return (result.content as { type: string; text?: string }[])
    .filter((block) => block.type === "text")
    .map((block) => block.text);
}

async function callTool(
  client: Awaited<ReturnType<typeof connect>>,
  name: string,
  args: Record<string, unknown> = {},
) {
  return client.callTool({ name, arguments: args });
}

describe("the bridge relays the instance", () => {
  it.each(["legacy", "modern"] as const)(
    "lists the instance's tools as they are, to a %s stdio client",
    async (era) => {
      const client = await connect({ era });

      const { tools } = await client.listTools();

      expect(tools.map(({ name }) => name)).toEqual(
        LEGACY_TOOLS.map(({ name }) => name),
      );
      expect(tools[0]?.inputSchema).toEqual(LEGACY_TOOLS[0]?.inputSchema);
    },
  );

  it("shows the tools of the token, with no release of the bridge", async () => {
    const instance = {
      current: {
        tools: [
          ...LEGACY_TOOLS,
          {
            name: "reply_to_reviewer",
            inputSchema: { type: "object" as const },
          },
        ],
      } as StubInstance,
    };
    const client = await connect({ instance });

    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name)).toContain("reply_to_reviewer");
  });

  it("relays the server's instructions", async () => {
    const client = await connect();

    expect(client.getInstructions()).toBe(INSTANCE_INSTRUCTIONS);
  });

  it("relays a call, its arguments and its answer, image included", async () => {
    let received: unknown;
    const instance = {
      current: {
        call: (_name: string, args: unknown) => {
          received = args;
          return {
            content: [
              { type: "text", text: "# Feedback fb-1" },
              { type: "image", data: "aW1hZ2U=", mimeType: "image/png" },
            ],
          };
        },
      } as StubInstance,
    };
    const client = await connect({ instance });

    const result = await callTool(client, "get_feedback", {
      feedback_id: "fb-1",
    });

    expect(received).toEqual({ feedback_id: "fb-1" });
    expect(result.content).toEqual([
      { type: "text", text: "# Feedback fb-1" },
      { type: "image", data: "aW1hZ2U=", mimeType: "image/png" },
    ]);
    expect(result.isError).toBeFalsy();
  });

  it("relays a refusal of the instance as the same tool error", async () => {
    const instance = {
      current: {
        call: () => ({
          isError: true,
          content: [
            { type: "text", text: "This token may not do that. (forbidden)" },
          ],
        }),
      } as StubInstance,
    };
    const client = await connect({ instance });

    const result = await callTool(client, "update_feedback_status");

    expect(result.isError).toBe(true);
    expect(texts(result)).toEqual(["This token may not do that. (forbidden)"]);
  });

  it("answers a tool the instance does not know as an unknown tool", async () => {
    const client = await connect();

    await expect(callTool(client, "delete_everything")).rejects.toThrow(
      /delete_everything not found/,
    );
  });
});

describe("the requests to the instance", () => {
  it("carry the token, the package in the User-Agent and the newest revision", async () => {
    const client = await connect();
    await client.listTools();

    expect(requests.length).toBeGreaterThan(0);
    for (const request of requests) {
      expect(request.headers.get("Authorization")).toBe("Bearer ff_test_token");
      expect(request.headers.get("User-Agent")).toBe(
        "@fasterfixes/mcp/1.0.0-test",
      );
    }
    const bodies = await Promise.all(
      requests.map((r) => r.json() as Promise<{ method: string }>),
    );
    expect(bodies[0]).toMatchObject({ method: "server/discover" });
    expect(bodies.map(({ method }) => method)).not.toContain("initialize");
  });

  it("send FASTER_FIXES_PROJECT as the default Project", async () => {
    const client = await connect({
      env: {
        FASTER_FIXES_TOKEN: "ff_test_token",
        FASTER_FIXES_PROJECT: "proj_abc",
      },
    });
    await client.listTools();

    for (const request of requests) {
      const url = new URL(request.url);
      expect(url.pathname).toBe("/api/mcp");
      expect(url.searchParams.get("project")).toBe("proj_abc");
    }
  });

  it("send no default Project when FASTER_FIXES_PROJECT is unset", async () => {
    const client = await connect();
    await client.listTools();

    for (const request of requests) {
      expect(new URL(request.url).searchParams.has("project")).toBe(false);
    }
  });
});

describe("when the instance cannot serve the bridge", () => {
  it.each([
    [401, /refused FASTER_FIXES_TOKEN/],
    [404, /Upgrade the instance, or stay on @fasterfixes\/mcp 0\.x\./],
  ])("stops on %i with one sentence", async (status, sentence) => {
    const instance = bridgeInstance(
      { FASTER_FIXES_TOKEN: "ff_test_token" },
      { current: { status } },
    );

    const connecting = instance.client();

    await expect(connecting).rejects.toBeInstanceOf(InstanceRefusedError);
    await expect(connecting).rejects.toThrow(sentence);
  });

  it("stops on 404 when the instance has no /api/mcp at all", async () => {
    const instance = bridgeInstance(
      {
        FASTER_FIXES_TOKEN: "ff_test_token",
        FASTER_FIXES_URL: "https://instance.test/elsewhere",
      },
      { current: {} },
    );

    await expect(instance.client()).rejects.toMatchObject({ status: 404 });
  });

  it("reports a network failure on the call that met it, and the next call tries again", async () => {
    const instance: { current: StubInstance | Error } = { current: {} };
    const client = await connect({ instance });

    instance.current = new TypeError("fetch failed");
    const failed = await callTool(client, "list_feedbacks");

    expect(failed.isError).toBe(true);
    expect(texts(failed)[0]).toMatch(
      /could not be reached: fetch failed\. Try the call again\./,
    );

    instance.current = {};
    const retried = await callTool(client, "list_feedbacks");

    expect(retried.isError).toBeFalsy();
    expect(texts(retried)).toEqual(["list_feedbacks ran."]);
  });

  it("starts without the instance and reaches it on the first call", async () => {
    const instance: { current: StubInstance | Error } = {
      current: new TypeError("fetch failed"),
    };
    const client = await connect({ instance });
    expect(client.getInstructions()).toBeUndefined();

    instance.current = {};
    const result = await callTool(client, "list_feedbacks");

    expect(texts(result)).toEqual(["list_feedbacks ran."]);
  });
});
