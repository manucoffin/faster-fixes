import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isCloud } from "@/utils/environment/env";
import { isWebhookDestinationAllowed } from "../_helpers/webhook-allowed-ip-ranges";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";
import {
  getWebhookAllowedIpRanges,
  type GetWebhookAllowedIpRangesOutput,
} from "./get-webhook-allowed-ip-ranges";

/** How long the check waits for DNS before it accepts the URL. */
export const WEBHOOK_URL_DNS_TIMEOUT_MS = 3000;

type LookupAddresses = (hostname: string) => Promise<string[]>;

type GetWebhookEndpointUrlRefusalDependencies = {
  isCloud: boolean;
  allowedRanges: GetWebhookAllowedIpRangesOutput;
  lookupAddresses: LookupAddresses;
};

async function lookupAllAddresses(hostname: string) {
  const results = await lookup(hostname, { all: true, verbatim: true });
  return results.map((result) => result.address);
}

async function lookupWithTimeout(
  lookupAddresses: LookupAddresses,
  hostname: string,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WEBHOOK_URL_DNS_TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      lookupAddresses(hostname).catch(() => null),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The registration check of a Webhook endpoint URL, run at creation and at
 * every URL change: `null` when the URL is accepted, else the one reason it is
 * refused. A courtesy, not the control: delivery filters the connected address
 * at every Attempt (ADR-0034), so a DNS failure or timeout accepts the URL.
 */
export async function getWebhookEndpointUrlRefusal(
  url: string,
  {
    isCloud: onCloud = isCloud(),
    allowedRanges = getWebhookAllowedIpRanges(),
    lookupAddresses = lookupAllAddresses,
  }: Partial<GetWebhookEndpointUrlRefusalDependencies> = {},
): Promise<WebhookEndpointUrlRefusal | null> {
  if (!URL.canParse(url)) return "invalid";
  const parsed = new URL(url);

  const schemes = onCloud ? ["https:"] : ["https:", "http:"];
  if (!schemes.includes(parsed.protocol)) {
    return parsed.protocol === "http:" ? "httpsRequired" : "invalid";
  }
  if (parsed.hostname === "") return "invalid";
  if (parsed.username !== "" || parsed.password !== "") return "credentials";

  const policy = { isCloud: onCloud, allowedRanges };
  // The URL parser keeps the brackets of an IPv6 literal.
  const host = parsed.hostname.replace(/^\[(.*)\]$/, "$1");

  if (isIP(host) !== 0) {
    return isWebhookDestinationAllowed(host, policy) ? null : "privateAddress";
  }

  const addresses = await lookupWithTimeout(lookupAddresses, host);
  if (addresses === null) return null;

  return addresses.every((address) =>
    isWebhookDestinationAllowed(address, policy),
  )
    ? null
    : "privateAddress";
}

export type GetWebhookEndpointUrlRefusalOutput = Awaited<
  ReturnType<typeof getWebhookEndpointUrlRefusal>
>;
