import { isIP } from "node:net";

/**
 * The address a limit per caller counts by: the first entry of
 * `X-Forwarded-For`, else `X-Real-IP`, as Better Auth reads it. An IPv6
 * address counts by its /64, since one host commonly holds the whole prefix.
 * `null` when no header holds an address, so the caller skips its limits per
 * address.
 */
export function readClientAddress(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return countedAddress(forwarded);
  const real = headers.get("x-real-ip")?.trim();
  return real ? countedAddress(real) : null;
}

function countedAddress(value: string): string | null {
  const address = stripPort(value);
  const version = isIP(address);
  if (version === 4) return address;
  if (version === 6) return ipv6Prefix(address);
  return null;
}

// `[2001:db8::1]:443` and `203.0.113.7:443` carry a port a proxy may append.
function stripPort(value: string) {
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(value);
  if (bracketed?.[1]) return bracketed[1];
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(value);
  if (v4WithPort?.[1]) return v4WithPort[1];
  return value;
}

function ipv6Prefix(address: string): string {
  const withoutZone = address.split("%")[0] ?? address;
  const groups = expandIpv6(withoutZone.toLowerCase());
  // An IPv4-mapped address is an IPv4 caller.
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(withoutZone);
  if (mapped?.[1]) return mapped[1];
  return `${groups.slice(0, 4).join(":")}::/64`;
}

function expandIpv6(address: string): string[] {
  // A trailing dotted IPv4 part stands for the last two groups.
  const dotted = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  let hex = address;
  if (dotted?.[1]) {
    const bytes = dotted[1].split(".").map(Number);
    const high = (((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0)).toString(16);
    const low = (((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0)).toString(16);
    hex = `${address.slice(0, -dotted[1].length)}${high}:${low}`;
  }

  const [head = "", tail] = hex.split("::");
  const headGroups = head ? head.split(":") : [];
  const tailGroups = tail ? tail.split(":") : [];
  const missing = 8 - headGroups.length - tailGroups.length;
  const groups =
    tail === undefined
      ? headGroups
      : [...headGroups, ...Array<string>(missing).fill("0"), ...tailGroups];
  return groups.map((group) => group.replace(/^0+(?=.)/, ""));
}
