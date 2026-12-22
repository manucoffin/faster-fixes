/**
 * Loads a file of the package with a `<script>` element carrying the
 * inserting script's nonce, so a nonce-only policy lets it run; a dynamic
 * `import()` cannot carry one. The file puts its module on a global, which
 * `read` checks. It is requested once per page session, even across `init`
 * calls, and a failure is never retried. Never rejects.
 */
export function createScriptModuleLoader<T>(
  document: Document,
  src: string,
  nonce: string,
  read: (view: Record<string, unknown> | null) => T | null,
): () => Promise<T | null> {
  let pending: Promise<T | null> | null = null;
  return () => {
    pending ??= new Promise<T | null>((resolve) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      if (nonce) script.nonce = nonce;
      script.addEventListener("load", () =>
        resolve(read(document.defaultView as Record<string, unknown> | null)),
      );
      script.addEventListener("error", () => resolve(null));
      document.head.appendChild(script);
    })
      // Trusted Types with no policy for script URLs throws on `src`: the file
      // is then unavailable, as when it fails to load.
      .catch(() => null);
    return pending;
  };
}

/** A file of the package on the CDN, at the exact version of the script. */
export function packageFileUrl(version: string, fileName: string) {
  return `https://cdn.jsdelivr.net/npm/@fasterfixes/widget@${version}/dist/${fileName}`;
}
