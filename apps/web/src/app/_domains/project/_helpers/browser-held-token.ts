/**
 * Whether a Reviewer's token is the secret their browser made on an Open
 * origin, which nobody handed out: they came from an Open origin and nobody
 * has used "New link" for them, which is what first stores the token
 * encrypted. Such a token is accepted on an Open origin only.
 */
export function isBrowserHeldToken(reviewer: {
  createdVia: string;
  tokenEncrypted: string | null;
}): boolean {
  return reviewer.createdVia === "open_origin" && !reviewer.tokenEncrypted;
}

const BROWSER_SECRET_REGEX = /^[0-9a-f]{48}$/i;

/**
 * Whether a secret has the form of a Reviewer token, 24 random bytes in
 * hexadecimal, as a browser must make it on an Open origin.
 */
export function isWellFormedBrowserSecret(secret: string): boolean {
  return BROWSER_SECRET_REGEX.test(secret);
}
