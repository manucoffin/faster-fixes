import ipaddr from "ipaddr.js";

type WebhookAllowedIpRange = ReturnType<typeof ipaddr.parseCIDR>;

type WebhookDestinationPolicy = {
  isCloud: boolean;
  allowedRanges: readonly WebhookAllowedIpRange[];
};

/**
 * Parses `WEBHOOK_ALLOWED_IP_RANGES`, a list of CIDR ranges separated by
 * commas or whitespace, empty by default. An invalid entry is returned apart
 * so the caller can log it, and never widens what is allowed (ADR-0034).
 */
export function parseWebhookAllowedIpRanges(value: string | undefined) {
  const ranges: WebhookAllowedIpRange[] = [];
  const invalidEntries: string[] = [];

  for (const entry of (value ?? "").split(/[\s,]+/)) {
    if (entry === "") continue;
    try {
      ranges.push(ipaddr.parseCIDR(entry));
    } catch {
      invalidEntries.push(entry);
    }
  }

  return { ranges, invalidEntries };
}

/**
 * Whether a request may reach this IP address: public unicast, or inside a
 * range the operator allowed on a self-hosted instance, and never link-local,
 * which covers the cloud metadata services (ADR-0034). The classification is
 * ipaddr.js's, the library the connection-time filter relies on, so IPv4-mapped,
 * NAT64 and 6to4 forms are never public unicast.
 */
export function isWebhookDestinationAllowed(
  address: string,
  { isCloud, allowedRanges }: WebhookDestinationPolicy,
) {
  if (!ipaddr.isValid(address)) return false;

  const parsed = ipaddr.parse(address);
  // An IPv4-mapped address reaches its IPv4 address: judge both forms.
  const forms = [parsed, ipaddr.process(address)];

  if (forms.some((form) => form.range() === "linkLocal")) return false;
  if (parsed.range() === "unicast") return true;
  // The cloud ignores the operator's ranges, so a misconfiguration cannot
  // open Faster Fixes' own network.
  if (isCloud) return false;

  return allowedRanges.some(([network, prefix]) =>
    forms.some(
      (form) => form.kind() === network.kind() && form.match(network, prefix),
    ),
  );
}
