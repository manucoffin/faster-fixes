/**
 * Where the "Replies by email" card of one page sends its acts: under the
 * Feedback link on the Feedback page, under the Share link on the Share link
 * page, where the browser-held Reviewer secret goes along.
 */
export type ReviewerEmailCardEndpoint = {
  /** The URL of an act, from its path under the page's API, e.g. `email/resend`. */
  url: (path: string) => string;
  /** Read when an act is sent, so a secret the browser holds is current. */
  headers: () => Record<string, string>;
  /** Runs after an act with its answer, so the card shows its new state. */
  onActed: (answer: unknown) => Promise<unknown> | void;
};

/** A refusal of one of the card's acts, carrying the code the card branches on. */
export class ReviewerEmailCardRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "ReviewerEmailCardRequestError";
  }
}

/** A `POST` of one of the card's acts, answering its JSON body or throwing its `{ error, code }`. */
export async function sendReviewerEmailCardRequest<T>(
  endpoint: ReviewerEmailCardEndpoint,
  path: string,
  body?: unknown,
): Promise<T | null> {
  const response = await fetch(endpoint.url(path), {
    method: "POST",
    headers:
      body === undefined
        ? endpoint.headers()
        : { ...endpoint.headers(), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return json as T | null;

  const error = json as { error?: string; code?: string } | null;
  throw new ReviewerEmailCardRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}
