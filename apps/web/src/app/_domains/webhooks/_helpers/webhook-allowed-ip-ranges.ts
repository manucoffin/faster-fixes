import ipaddr from "ipaddr.js";

type WebhookAllowedIpRange = ReturnType<typeof ipaddr.parseCIDR>;

export type WebhookDestinationPolicy = {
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

type WebhookIpAddress = ReturnType<typeof ipaddr.parse>;

const ipv4CompatibleRange = ipaddr.parseCIDR("::/96");
const nat64Range = ipaddr.parseCIDR("64:ff9b::/96");
const sixToFourRange = ipaddr.parseCIDR("2002::/16");

/**
 * The address itself and the IPv4 address it carries, if any: IPv4-mapped,
 * IPv4-compatible and NAT64 in their last 32 bits, 6to4 in bits 16 to 48.
 */
function getAddressForms(address: WebhookIpAddress): WebhookIpAddress[] {
  if (!(address instanceof ipaddr.IPv6)) return [address];
  if (address.isIPv4MappedAddress()) return [address, address.toIPv4Address()];

  const bytes = address.toByteArray();
  if (address.match(ipv4CompatibleRange) || address.match(nat64Range)) {
    return [address, new ipaddr.IPv4(bytes.slice(12, 16))];
  }
  if (address.match(sixToFourRange)) {
    return [address, new ipaddr.IPv4(bytes.slice(2, 6))];
  }
  return [address];
}

/**
 * Whether a request may reach this IP address: public unicast, or inside a
 * range the operator allowed on a self-hosted instance, and never link-local,
 * which covers the cloud metadata services (ADR-0034). The classification is
 * ipaddr.js's, the library the connection-time filter relies on. An IPv6 form
 * that carries an IPv4 address is judged on both, so it can neither hide a
 * link-local address nor pass for public unicast (IPv4-compatible `::7f00:1`).
 */
export function isWebhookDestinationAllowed(
  address: string,
  { isCloud, allowedRanges }: WebhookDestinationPolicy,
) {
  if (!ipaddr.isValid(address)) return false;

  const parsed = ipaddr.parse(address);
  const forms = getAddressForms(parsed);
  const isIpv4Compatible =
    parsed instanceof ipaddr.IPv6 && parsed.match(ipv4CompatibleRange);

  if (forms.some((form) => form.range() === "linkLocal")) return false;
  if (!isIpv4Compatible && forms.every((form) => form.range() === "unicast")) {
    return true;
  }
  // The cloud ignores the operator's ranges, so a misconfiguration cannot
  // open Faster Fixes' own network.
  if (isCloud) return false;

  return allowedRanges.some(([network, prefix]) =>
    forms.some(
      (form) => form.kind() === network.kind() && form.match(network, prefix),
    ),
  );
}
