# The widget identifies its Project by a public ID, secured by allowed origins + reviewer token — not a secret API key

- **Status**: Accepted
- **Date**: 2026-05-30

The widget previously embedded a per-Project `apiKey` (`ff_` + 256-bit random), stored SHA-256-hashed at rest with only the last 4 chars shown and a "regenerate" flow — i.e. treated as a secret. But the key ships in the customer's client bundle (e.g. `layout.tsx` reads `NEXT_PUBLIC_FF_API_KEY`), so it was never actually confidential. We are replacing it: the widget embeds the public `publicId` (`proj_` + 96-bit random), and a request is authorized by (1) the browser-set `Origin` matching the Project's registered **domain or a subdomain of it**, and (2) a per-**Reviewer token**. Genuine secrets remain only on the agent/MCP surface (`ff_agent_` tokens).

## Why

- The widget identifier is unavoidably public (embedded in client code). Hashing it and showing only the last 4 implied a confidentiality the value never had. The real controls were already `validateOrigin` + the Reviewer token; the `apiKey` only **resolved the Project** and **bucketed the rate limit** — both of which `publicId` does equally well (and `publicId` is indexed, whereas `apiKeyHash` was not).
- Exposing `publicId` in the widget adds **no risk over today**: it already exists on every Project, is already public (shown as "Project ID", used by the agent API), and is 96-bit random (unguessable). The only endpoint reachable with the bare identifier is `GET /api/v1/widget/config` → `{ enabled, branding }`. Reading or submitting Feedback requires the Reviewer token, which the identifier cannot mint (reviewer tokens are created in the dashboard and delivered to reviewers by URL param / localStorage — there is no public minting endpoint).

## Allowed origins = domain + subdomains, not a free-form allowlist

`projects` is the billed unit (Free 1 / Pro 5 / higher ∞) and a Project is _one website_. A free-form domain allowlist would let one Project serve unrelated sites under a single billable unit, **bypassing per-website pricing**. Instead, a Project's widget is allowed on its registered domain and any subdomain (`*.acme.com`) plus localhost. This covers the real need — staging / preview / app environments of the _same_ site — without letting one Project span unrelated domains. An unrelated domain (`otherclient.com`) does not match and therefore requires its own Project, which is billed.

## Alternatives considered

- **Keep a distinct publishable key (`pk_`-style): public, but separate from `publicId`.** Rejected. Its only real advantage over `publicId` is independent rotation and a future home for per-key scopes; but with origin as the security boundary, **editing the domain already provides revocation**, so rotation is largely redundant. Re-introducing a scoped-key table later is additive and back-compatible, so we defer it (YAGNI) rather than carry a second public identifier now.
- **Make the widget key a genuine secret** (server-side proxy, signed tokens). Rejected: a large redesign for a surface that is structurally public, and the secret need is already met by agent tokens.
- **Free-form multi-domain allowlist** (the original request). Rejected: leaks per-Project pricing, as above.

## Consequences

- `resolveProject` accepts **both** `proj_` (lookup by `publicId`, indexed) and legacy `ff_` (lookup by `apiKeyHash`) via **prefix routing**, so live customer installs keep working with zero code changes on their side. The migration is staged and non-breaking.
- The only irreversible step — dropping `apiKeyHash` / `apiKeyLastFour` and the legacy fallback — is **gated on telemetry showing zero legacy `ff_` resolutions over a sustained window**, not a guessed deadline. The legacy branch logs each resolution for this purpose.
- Rate limiting re-keys from `apiKeyHash` to `project.id` (identical behaviour for both resolution paths).
- The `@fasterfixes/react` **`apiKey` prop name** and the **`X-API-Key` header** are retained for backward compatibility; the value is now a `publicId`. Renaming them is a breaking package change deferred to a future major version.
- `validate-origin.ts` loosens to allow subdomains (suffix match with a leading-dot boundary, so `evil-acme.com` and `acme.com.evil.com` do not match). Strictly additive — existing exact-domain matches still pass.
- The "regenerate API key" feature is retired. **Do not** re-introduce a secret widget key to "harden" the widget — the surface is public by design and the security lives in allowed origins + Reviewer token. The asymmetry with agent tokens (which _are_ real secrets) is deliberate.
- Step-by-step migration tasks live in `_internals/publishable-key-migration-plan.md`.

## Amendment 2026-12-14: Extra origins, and Open origins where the origin match is the only gate

Two decisions of the public API redesign (issue #722) change the rule above. It is amended, not reversed: a Project is still one website and the billed unit.

**Extra origins.** The Allowed origins become the Project's domain, its subdomains and its **Extra origins**, plus localhost.

- An Extra origin is a host or a host pattern declared on the Project for another environment of the same website: a PR preview, a staging host on another domain.
- A pattern holds at most one `*`, which never crosses a dot. It stands for one or more characters, cannot sit in the public suffix, and the label directly under the public suffix keeps a literal part: `*.vercel.app` is refused, while `mysite-*.vercel.app` and `*.mysite.pages.dev` pass. The public suffix is read from the Public Suffix List with its private section, which makes `vercel.app` or `pages.dev` a suffix. Subdomains of an Extra origin are not implied.
- **The guard against one Project serving unrelated sites is a ceiling**, 3 per Project on every Plan, not a check of the host. An allowlist of preview hosts was rejected because it excludes an agency's own staging domain; a proof of ownership was rejected because it does not prove "same website".
- The other deterrents: one inbox for the Project, and a Reviewer link always built on the Project's domain.
- Removing an Extra origin is an immediate filter on Widget requests. It invalidates no Reviewer token.

**Open origins.** A Project can list **Open origins**: Allowed origins where anyone can give Feedback without a Reviewer token.

- **On an Open origin the origin match is the only gate.** "The gate on Feedback access is the Reviewer token" no longer holds there: a visitor becomes a Reviewer at their first Feedback, identified by a secret their browser holds. An Open origin is therefore public: the origin match keeps other sites' pages from embedding the Widget, but a script outside a browser can send any `Origin`, so anyone can read and write there what a visitor can.
- An entry must fall inside the Allowed origins, with the grammar of Extra origins and no implied subdomains. A request must be both allowed and open.
- Origins are opened, not a link. A secret link modelled on the Share link was rejected: the URL people click is the bare preview URL, and a link would have to be rebuilt for every new preview host.
- The guards are a confirmation in the dashboard, limits per IP address, a separate budget for open submissions, and Member actions (deactivate a Reviewer, delete all their Feedback, close the origin). No CAPTCHA and no moderation queue.
- Spam can therefore reach Trackers, Notification channels and Webhook endpoints. That is the risk accepted by opening an origin. Open origins come with the paid Plans only: on the free Plan, the Feedback limit would let the first visitor fill the Project.

Both apply to the Widget routes only. The Feedback page, a Video's Share link page and the API have no origin check and gain none.
