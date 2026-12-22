export type UmamiPayload = {
  url?: string;
  referrer?: string;
  [key: string]: unknown;
};

// Pages whose path carries a secret: Share, Feedback, Testimonial and Stop links.
const SECRET_PATH = /^\/(review|feedback|testimonial|stop)\//;

// Only makes a relative URL parsable.
const PLACEHOLDER_ORIGIN = "http://placeholder.invalid";

/**
 * Removes the secrets a URL can carry from what is sent to Umami. Returns
 * `false`, which cancels the send, for a page whose path is itself a secret.
 */
export function redactUmamiPayload(payload: UmamiPayload, origin: string) {
  const url = redactUrl(payload.url, origin);
  if (url === null) {
    return false;
  }

  return {
    ...payload,
    url,
    referrer: redactUrl(payload.referrer, origin) ?? "",
  };
}

function redactUrl(value: string | undefined, origin: string) {
  if (!value) {
    return value;
  }

  const isRelative = value.startsWith("/");
  const base = isRelative ? PLACEHOLDER_ORIGIN : undefined;
  if (!URL.canParse(value, base)) {
    return null;
  }

  const url = new URL(value, base);
  if (!isRelative && url.origin !== origin) {
    return value;
  }
  if (SECRET_PATH.test(url.pathname)) {
    return null;
  }

  // Query strings hold password reset tokens and signed sign-in requests, so
  // only campaign parameters are kept.
  for (const name of [...url.searchParams.keys()]) {
    if (!name.startsWith("utm_")) {
      url.searchParams.delete(name);
    }
  }

  return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.href;
}
