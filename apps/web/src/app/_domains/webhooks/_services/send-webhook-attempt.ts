import http from "node:http";
import https from "node:https";
import {
  RequestFilteringHttpAgent,
  RequestFilteringHttpsAgent,
} from "request-filtering-agent";
import {
  isWebhookDestinationAllowed,
  type WebhookDestinationPolicy,
} from "../_helpers/webhook-allowed-ip-ranges";
import {
  WEBHOOK_ATTEMPT_TIMEOUT_MS,
  WEBHOOK_RESPONSE_EXCERPT_BYTES,
} from "../_helpers/webhook-limits";
import type { WebhookAttemptFailureReason } from "../_types/webhook-attempt-failure-reason";

type SendWebhookAttemptInput = {
  url: string;
  headers: Record<string, string>;
  body: string;
  policy: WebhookDestinationPolicy;
  timeoutMs?: number;
};

type WebhookAttemptOutcome =
  | {
      kind: "response";
      isSuccess: boolean;
      statusCode: number;
      durationMs: number;
      responseExcerpt: string;
    }
  | {
      kind: "failure";
      isSuccess: false;
      reason: WebhookAttemptFailureReason;
      durationMs: number;
    };

const DNS_ERROR_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "EAI_FAIL"]);
const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "ETIMEDOUT",
  "ECONNABORTED",
]);
const TLS_ERROR_CODES = new Set([
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "EPROTO",
]);

function getErrorFailureReason(error: unknown): WebhookAttemptFailureReason {
  const code =
    error instanceof Error && "code" in error ? String(error.code) : "";
  if (DNS_ERROR_CODES.has(code)) return "dnsFailure";
  if (CONNECTION_ERROR_CODES.has(code)) return "connectionFailure";
  if (
    TLS_ERROR_CODES.has(code) ||
    code.startsWith("ERR_TLS_") ||
    code.startsWith("ERR_SSL_")
  ) {
    return "tlsFailure";
  }
  return "other";
}

/**
 * Sends one Attempt: a single POST to the endpoint's URL, through
 * `request-filtering-agent` on `node:http` and `node:https`, never `fetch`,
 * which cannot take an agent (ADR-0034). The only module of the webhooks
 * domain that opens a socket. Whatever the receiver or the network did, it
 * returns an outcome rather than throwing: a response, `2xx` or not, with the
 * first 1 KB of its body, or a failure with its reason. Redirects are not
 * followed, and the timeout bounds the whole exchange.
 */
export function sendWebhookAttempt({
  url,
  headers,
  body,
  policy,
  timeoutMs = WEBHOOK_ATTEMPT_TIMEOUT_MS,
}: SendWebhookAttemptInput): Promise<WebhookAttemptOutcome> {
  const startedAt = performance.now();
  const getDurationMs = () => Math.round(performance.now() - startedAt);
  const fail = (reason: WebhookAttemptFailureReason) =>
    Promise.resolve<WebhookAttemptOutcome>({
      kind: "failure",
      isSuccess: false,
      reason,
      durationMs: getDurationMs(),
    });

  if (!URL.canParse(url)) return fail("other");
  const parsed = new URL(url);
  const schemes = policy.isCloud ? ["https:"] : ["https:", "http:"];
  if (!schemes.includes(parsed.protocol)) return fail("schemeRefused");

  // Set by the filter, so a refused address is told apart from any other
  // connection error whatever shape the agent gives that error.
  let isBlocked = false;
  const agentOptions = {
    keepAlive: false,
    // Every address reaches the filter, which applies the one judgement the
    // registration check also uses (ADR-0034).
    allowPrivateIPAddress: true,
    allowMetaIPAddress: true,
    filter: (address: string, { raw }: { raw: string }) => {
      // Judged on the normalised address and on the one the socket was
      // given, so an IPv6 form cannot pass for the IPv4 address it carries.
      const isAllowed =
        isWebhookDestinationAllowed(address, policy) &&
        isWebhookDestinationAllowed(raw, policy);
      if (!isAllowed) isBlocked = true;
      return isAllowed;
    },
  };
  const isHttps = parsed.protocol === "https:";
  const agent = isHttps
    ? new RequestFilteringHttpsAgent(agentOptions)
    : new RequestFilteringHttpAgent(agentOptions);
  const request = isHttps ? https.request : http.request;

  return new Promise<WebhookAttemptOutcome>((resolve) => {
    let isSettled = false;
    const settle = (outcome: WebhookAttemptOutcome) => {
      if (isSettled) return;
      isSettled = true;
      clearTimeout(timer);
      outgoing.destroy();
      agent.destroy();
      resolve(outcome);
    };
    const settleWithFailure = (reason: WebhookAttemptFailureReason) =>
      settle({
        kind: "failure",
        isSuccess: false,
        reason,
        durationMs: getDurationMs(),
      });

    const outgoing = request(
      parsed,
      {
        method: "POST",
        agent,
        headers: { ...headers, "content-length": Buffer.byteLength(body) },
      },
      (response) => {
        const statusCode = response.statusCode ?? 0;
        const chunks: Buffer[] = [];
        let length = 0;
        const settleWithResponse = () =>
          settle({
            kind: "response",
            isSuccess: statusCode >= 200 && statusCode < 300,
            statusCode,
            durationMs: getDurationMs(),
            responseExcerpt: Buffer.concat(chunks)
              .subarray(0, WEBHOOK_RESPONSE_EXCERPT_BYTES)
              .toString("utf8"),
          });

        response.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          length += chunk.length;
          if (length >= WEBHOOK_RESPONSE_EXCERPT_BYTES) settleWithResponse();
        });
        response.on("end", settleWithResponse);
        // The code and headers arrived: a body cut short still counts as
        // the response the receiver gave.
        response.on("error", settleWithResponse);
        response.on("aborted", settleWithResponse);
      },
    );

    const timer = setTimeout(() => settleWithFailure("timeout"), timeoutMs);

    outgoing.on("error", (error) =>
      settleWithFailure(
        isBlocked ? "blockedDestination" : getErrorFailureReason(error),
      ),
    );
    outgoing.end(body);
  });
}

export type SendWebhookAttemptOutput = Awaited<
  ReturnType<typeof sendWebhookAttempt>
>;
