import { parseWebhookAllowedIpRanges } from "../_helpers/webhook-allowed-ip-ranges";

/**
 * The private ranges a self-hosted operator allowed with
 * `WEBHOOK_ALLOWED_IP_RANGES`. An invalid entry is logged and left out, so it
 * never widens what is allowed. The cloud ignores the ranges where they are
 * judged, in `isWebhookDestinationAllowed`.
 */
export function getWebhookAllowedIpRanges(
  value = process.env.WEBHOOK_ALLOWED_IP_RANGES,
) {
  const { ranges, invalidEntries } = parseWebhookAllowedIpRanges(value);

  for (const entry of invalidEntries) {
    console.warn(
      `[webhooks] ignoring "${entry}" in WEBHOOK_ALLOWED_IP_RANGES: not a CIDR range`,
    );
  }

  return ranges;
}

export type GetWebhookAllowedIpRangesOutput = ReturnType<
  typeof getWebhookAllowedIpRanges
>;
