/**
 * GitHub answered an OAuth request with something we cannot use.
 * Infrastructure, like `LinearRequestError`: a plain `Error` subclass, never a
 * `DomainError` (ADR 0012).
 */
export class GitHubRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitHubRequestError";
  }
}
