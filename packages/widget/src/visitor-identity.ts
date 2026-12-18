import { ApiError, STORAGE_KEY_TOKEN } from "@fasterfixes/core";
import type { FeedbackClient } from "@fasterfixes/core";

// The server's bounds for a name given on an Open origin.
const MAX_NAME_LENGTH = 50;

/** The name as the server stores it: trimmed, inner spaces collapsed. */
export function normalizeVisitorName(raw: string) {
  return raw.trim().replace(/\s+/g, " ");
}

export function isVisitorNameValid(raw: string) {
  const name = normalizeVisitorName(raw);
  return name.length >= 1 && name.length <= MAX_NAME_LENGTH;
}

/** 24 random bytes in hexadecimal, the form of every Reviewer token. */
export function createReviewerSecret(
  random: Pick<Crypto, "getRandomValues"> = crypto,
) {
  const bytes = random.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/**
 * Whether the comment form's Submit is enabled: a comment, and while the
 * browser has no identity, a valid name.
 */
export function canSubmitComment({
  comment,
  name,
  nameAsked,
}: {
  comment: string;
  name: string;
  nameAsked: boolean;
}) {
  if (comment.trim() === "") return false;
  return !nameAsked || isVisitorNameValid(name);
}

/**
 * Whether a refusal is shown as the neutral sentence on an Open origin: a
 * limit, or the origin closed while the page was open.
 */
export function isOpenFeedbackRefusal(error: unknown) {
  return (
    error instanceof ApiError && (error.status === 429 || error.status === 403)
  );
}

type IdentityStorage = Pick<Storage, "setItem">;

export type ReviewerIdentity = {
  /** The token every write sends, `null` until the server accepts one. */
  readonly token: string | null;
  /** What was typed as a name, kept from one form to the next on the page. */
  name: string;
  /**
   * Resolves with the token, first creating the Reviewer under `name` when
   * the browser has none. A retry after a failure, or after a lost answer,
   * sends the same secret, so the server gives back the same Reviewer.
   */
  ensure: (name: string) => Promise<string>;
};

/**
 * The identity a browser writes under. A visitor of an Open origin starts
 * without one and gains it at their first Submit: the browser makes the
 * secret, the server accepts it, and it is stored under the key of the
 * Reviewer token, replacing an unknown one. When the browser refuses storage,
 * the identity lasts for the page.
 */
export function createReviewerIdentity({
  token,
  client,
  storage,
  makeSecret = createReviewerSecret,
}: {
  token: string | null;
  client: Pick<FeedbackClient, "createReviewer">;
  storage: () => IdentityStorage;
  makeSecret?: () => string;
}): ReviewerIdentity {
  let current = token;
  let secret: string | null = null;

  return {
    get token() {
      return current;
    },
    name: "",
    async ensure(name) {
      if (current) return current;
      const { createReviewer } = client;
      if (!createReviewer) throw new Error("Reviewer creation not offered");
      secret ??= makeSecret();
      await createReviewer.call(client, normalizeVisitorName(name), secret);
      current = secret;
      try {
        storage().setItem(STORAGE_KEY_TOKEN, secret);
      } catch {
        // Private mode or blocked storage: the identity lasts for the page.
      }
      return current;
    },
  };
}
