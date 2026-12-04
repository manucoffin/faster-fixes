// A local Webhook receiver for exercising Deliveries by hand. Listens on a
// port, verifies each request with `standardwebhooks` against every Signing
// secret it is given, prints the Webhook event and whether the signature
// held, and answers 204, or 500 with --fail, or stalls past the Attempt
// timeout with --stall.
//
//   pnpm webhook:receiver --secret whsec_... [--secret whsec_...] [--port 4545] [--fail | --stall]
//
// Reach it in self-hosted mode with WEBHOOK_ALLOWED_IP_RANGES=127.0.0.0/8 and
// the endpoint URL http://127.0.0.1:<port>/, or on cloud mode through a tunnel.
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import process from "node:process";
import { parseArgs } from "node:util";
import { Webhook } from "standardwebhooks";

// Past the 10 second Attempt timeout, so the sender reports a timeout.
const STALL_MS = 15_000;

const { values } = parseArgs({
  options: {
    secret: { type: "string", multiple: true },
    port: { type: "string", default: "4545" },
    fail: { type: "boolean", default: false },
    stall: { type: "boolean", default: false },
  },
});

const secrets = values.secret ?? [];
if (secrets.length === 0) {
  console.error(
    "Usage: pnpm webhook:receiver --secret whsec_... [--secret whsec_...] [--port 4545] [--fail | --stall]",
  );
  process.exit(1);
}

function verify(secret, body, headers) {
  try {
    new Webhook(secret).verify(body, headers);
    return "valid";
  } catch (error) {
    return `invalid (${error instanceof Error ? error.message : String(error)})`;
  }
}

const server = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const body = Buffer.concat(chunks).toString("utf8");
    const headers = {
      "webhook-id": request.headers["webhook-id"] ?? "",
      "webhook-timestamp": request.headers["webhook-timestamp"] ?? "",
      "webhook-signature": request.headers["webhook-signature"] ?? "",
    };

    console.log(
      `\n${new Date().toISOString()} ${request.method} ${request.url}`,
    );
    console.log("Headers:", {
      ...headers,
      "content-type": request.headers["content-type"],
      "user-agent": request.headers["user-agent"],
    });
    secrets.forEach((secret, index) => {
      console.log(
        `Signature with secret #${index + 1}: ${verify(secret, body, headers)}`,
      );
    });
    try {
      console.log("Webhook event:", JSON.stringify(JSON.parse(body), null, 2));
    } catch {
      console.log("Body (not JSON):", body);
    }

    if (values.stall) {
      console.log(`Stalling for ${STALL_MS / 1000} s.`);
      setTimeout(() => response.writeHead(204).end(), STALL_MS);
      return;
    }
    const status = values.fail ? 500 : 204;
    console.log(`Answering ${status}.`);
    response.writeHead(status).end();
  });
});

server.listen(Number(values.port), "127.0.0.1", () => {
  let mode = "answering 204";
  if (values.fail) mode = "failing with 500";
  if (values.stall) mode = "stalling";
  console.log(`Webhook receiver on http://127.0.0.1:${values.port}/, ${mode}.`);
});
