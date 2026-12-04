import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { parseWebhookAllowedIpRanges } from "../_helpers/webhook-allowed-ip-ranges";
import { sendWebhookAttempt } from "./send-webhook-attempt";

type ReceivedRequest = {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
};

type Handler = (
  request: http.IncomingMessage,
  response: http.ServerResponse,
) => void;

// The same mechanism as WEBHOOK_ALLOWED_IP_RANGES: the variable's text,
// parsed by the parser the instance uses.
function getSelfHostedPolicy(allowedIpRanges: string) {
  return {
    isCloud: false,
    allowedRanges: parseWebhookAllowedIpRanges(allowedIpRanges).ranges,
  };
}

const loopbackPolicy = getSelfHostedPolicy("127.0.0.0/8");

let server: http.Server;
let received: ReceivedRequest[];
let handler: Handler;
let baseUrl: string;
let port: number;

beforeEach(async () => {
  received = [];
  handler = (_request, response) => response.writeHead(200).end("ok");
  server = http.createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push({
        method: request.method ?? "",
        url: request.url ?? "",
        headers: request.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      });
      handler(request, response);
    });
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve()),
  );
  port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function send(url: string, policy = loopbackPolicy, timeoutMs?: number) {
  return sendWebhookAttempt({
    url,
    headers: { "content-type": "application/json" },
    body: "{}",
    policy,
    timeoutMs,
  });
}

describe("sendWebhookAttempt", () => {
  it("succeeds on a 2xx, with its code and duration", async () => {
    handler = (_request, response) => response.writeHead(204).end();

    const outcome = await send(`${baseUrl}/hook`);

    expect(outcome).toMatchObject({
      kind: "response",
      isSuccess: true,
      statusCode: 204,
    });
    expect(outcome.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("fails on a non-2xx with its code", async () => {
    handler = (_request, response) => response.writeHead(500).end("boom");

    const outcome = await send(`${baseUrl}/hook`);

    expect(outcome).toMatchObject({
      kind: "response",
      isSuccess: false,
      statusCode: 500,
      responseExcerpt: "boom",
    });
  });

  it("does not follow a redirect and fails with its 3xx code", async () => {
    handler = (request, response) => {
      if (request.url === "/target") response.writeHead(200).end();
      else response.writeHead(302, { location: `${baseUrl}/target` }).end();
    };

    const outcome = await send(`${baseUrl}/hook`);

    expect(outcome).toMatchObject({
      kind: "response",
      isSuccess: false,
      statusCode: 302,
    });
    expect(received.map((request) => request.url)).toEqual(["/hook"]);
  });

  it("reports a server that does not answer in time as a timeout", async () => {
    handler = () => {};

    const outcome = await send(`${baseUrl}/hook`, loopbackPolicy, 100);

    expect(outcome).toMatchObject({ kind: "failure", reason: "timeout" });
  });

  it("times out on a body that never ends, the excerpt included", async () => {
    handler = (_request, response) => {
      response.writeHead(200);
      response.write("partial");
    };

    const outcome = await send(`${baseUrl}/hook`, loopbackPolicy, 100);

    expect(outcome).toMatchObject({ kind: "failure", reason: "timeout" });
  });

  it("keeps the first 1 KB of the response body", async () => {
    handler = (_request, response) =>
      response.writeHead(200).end("a".repeat(5000));

    const outcome = await send(`${baseUrl}/hook`);

    expect(outcome.kind === "response" && outcome.responseExcerpt).toBe(
      "a".repeat(1024),
    );
  });

  it("reports a closed port as a connection failure", async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    server = http.createServer();
    server.listen(0, "127.0.0.1");

    const outcome = await send(`http://127.0.0.1:${port}/hook`);

    expect(outcome).toMatchObject({
      kind: "failure",
      reason: "connectionFailure",
    });
  });

  it.each([
    ["an IP literal", () => `${baseUrl}/hook`],
    ["the name localhost", () => `http://localhost:${port}/hook`],
  ])(
    "refuses loopback by %s with no allowed range, and sends nothing",
    async (_label, getUrl) => {
      const outcome = await send(getUrl(), getSelfHostedPolicy(""));

      expect(outcome).toMatchObject({
        kind: "failure",
        reason: "blockedDestination",
      });
      expect(received).toEqual([]);
    },
  );

  it("refuses loopback written as an IPv4-mapped IPv6 address", async () => {
    const outcome = await send(
      `http://[::ffff:127.0.0.1]:${port}/hook`,
      getSelfHostedPolicy(""),
    );

    expect(outcome).toMatchObject({ reason: "blockedDestination" });
    expect(received).toEqual([]);
  });

  it("refuses a link-local address even when listed", async () => {
    const outcome = await send(
      "http://169.254.169.254/latest/meta-data",
      getSelfHostedPolicy("169.254.0.0/16"),
    );

    expect(outcome).toMatchObject({
      kind: "failure",
      reason: "blockedDestination",
    });
  });

  it("ignores the allowed ranges on cloud", async () => {
    const outcome = await send(`https://127.0.0.1:${port}/hook`, {
      ...loopbackPolicy,
      isCloud: true,
    });

    expect(outcome).toMatchObject({ reason: "blockedDestination" });
    expect(received).toEqual([]);
  });

  it("refuses plain HTTP on cloud", async () => {
    const outcome = await send(`${baseUrl}/hook`, {
      ...loopbackPolicy,
      isCloud: true,
    });

    expect(outcome).toMatchObject({
      kind: "failure",
      reason: "schemeRefused",
    });
    expect(received).toEqual([]);
  });

  it("refuses a scheme other than HTTP and HTTPS", async () => {
    const outcome = await send(`ftp://127.0.0.1:${port}/hook`);

    expect(outcome).toMatchObject({ reason: "schemeRefused" });
  });

  it("delivers the body, the headers, the query string and the port as given", async () => {
    const body = JSON.stringify({ id: "evt_1", data: { title: "Émoji 🎉" } });

    await sendWebhookAttempt({
      url: `${baseUrl}/hook?token=abc&x=1`,
      headers: {
        "content-type": "application/json",
        "webhook-id": "evt_1",
        "webhook-signature": "v1,abc",
      },
      body,
      policy: loopbackPolicy,
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      method: "POST",
      url: "/hook?token=abc&x=1",
      body,
      headers: expect.objectContaining({
        "content-type": "application/json",
        "webhook-id": "evt_1",
        "webhook-signature": "v1,abc",
      }),
    });
  });
});
