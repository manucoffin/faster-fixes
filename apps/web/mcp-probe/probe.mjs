// Throwaway probe client.
// Usage: node mcp-probe/probe.mjs <base-url> [image sizes in bytes...] ["Header-Name: value"...]
import { createHash } from "node:crypto";
import process from "node:process";

import * as v2 from "@modelcontextprotocol/client";
import { Client as V1Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as V1Transport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = process.argv[2] ?? "http://localhost:3000";
const args = process.argv.slice(3);
const sizes = args.filter((arg) => /^\d+$/.test(arg)).map(Number);
const imageSizes = sizes.length > 0 ? sizes : [0, 1_000_000, 3_000_000];
const url = new URL("/api/mcp?project=proj_default", base);
const extraHeaders = Object.fromEntries(
  args
    .filter((arg) => arg.includes(":"))
    .map((arg) => arg.split(/:\s*(.*)/s).slice(0, 2)),
);

const headers = (token) => ({
  requestInit: {
    headers: { ...extraHeaders, Authorization: `Bearer ${token}` },
  },
});

const clients = {
  "v1 sdk (legacy)": (token) => ({
    client: new V1Client({ name: "probe-v1", version: "0.0.0" }),
    transport: new V1Transport(url, headers(token)),
  }),
  "v2 client, mode legacy": (token) => ({
    client: new v2.Client({ name: "probe-v2-legacy", version: "0.0.0" }),
    transport: new v2.StreamableHTTPClientTransport(url, headers(token)),
  }),
  "v2 client, mode auto": (token) => ({
    client: new v2.Client(
      { name: "probe-v2-auto", version: "0.0.0" },
      { versionNegotiation: { mode: "auto" } },
    ),
    transport: new v2.StreamableHTTPClientTransport(url, headers(token)),
  }),
  "v2 client, pinned 2026-07-28": (token) => ({
    client: new v2.Client(
      { name: "probe-v2-pin", version: "0.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    ),
    transport: new v2.StreamableHTTPClientTransport(url, headers(token)),
  }),
};

const text = (result) => result.content.find((c) => c.type === "text")?.text;

async function run(label, make) {
  console.log(`\n== ${label}`);
  try {
    const { client, transport } = make("ff_api_full_secret");
    await client.connect(transport);
    const version =
      client.getNegotiatedProtocolVersion?.() ??
      transport.protocolVersion ??
      "unknown";
    console.log(
      `  negotiated: ${version}, session: ${transport.sessionId ?? "none"}`,
    );

    const tools = (await client.listTools()).tools.map((t) => t.name);
    console.log(`  tools (full token): ${tools.join(", ")}`);

    const who = JSON.parse(text(await client.callTool({ name: "whoami" })));
    console.log(`  whoami: ${JSON.stringify(who)}`);

    for (const bytes of imageSizes) {
      const started = Date.now();
      try {
        const result = await client.callTool({
          name: "get_image",
          arguments: { bytes },
        });
        const meta = JSON.parse(text(result));
        const image = result.content.find((c) => c.type === "image");
        const sha = createHash("sha256").update(image.data).digest("hex");
        console.log(
          `  image ${bytes} B: ${sha === meta.sha256 ? "intact" : "CORRUPT"}, ${image.data.length} base64 chars, ${Date.now() - started} ms`,
        );
      } catch (error) {
        console.log(
          `  image ${bytes} B: FAILED ${error.message?.slice(0, 300)}`,
        );
      }
    }
    await client.close();

    const readonly = make("ff_api_readonly_secret");
    await readonly.client.connect(readonly.transport);
    const fewer = (await readonly.client.listTools()).tools.map((t) => t.name);
    console.log(`  tools (read-only token): ${fewer.join(", ")}`);
    await readonly.client.close();
  } catch (error) {
    console.log(`  FAILED: ${error.message?.slice(0, 500)}`);
  }
}

const anonymous = await fetch(url, {
  method: "POST",
  headers: { ...extraHeaders, "content-type": "application/json" },
  body: "{}",
});
console.log(
  `no token: ${anonymous.status} ${anonymous.headers.get("www-authenticate")}`,
);

for (const [label, make] of Object.entries(clients)) await run(label, make);
