# ADR-0034: Webhook requests are filtered at connection time, through `request-filtering-agent` on `node:https`

- **Status**: Accepted
- **Date**: 2026-12-04

## Context

A Webhook endpoint's URL is supplied by a customer, and Faster Fixes sends requests to it from inside its own network. Without a control, a customer could aim it at a loopback address, a private range or the cloud metadata service. Validating the URL when it is saved is not enough: a hostname can resolve to a public address then and to a private one when the request is sent (issue #635). A self-hosted instance has the opposite need: its receivers often sit on a private network (issue #641).

## Decision

- **Only public unicast destinations are allowed.** This is an allow rule, not a deny-list: loopback, RFC 1918, link-local, CGNAT, multicast, reserved, unspecified and ULA addresses are all refused, as are their IPv4-mapped, NAT64 and 6to4 forms.
- **The check runs at connection time, on every Attempt**, on the address the socket actually connects to, IP literals included. Redirects are not followed.
- **The mechanism is `request-filtering-agent` on `node:https` and `node:http`**, so the Delivery client does not use `fetch`: the built-in `fetch` cannot take an `http.Agent`.
- **A self-hosted operator allows private ranges through `WEBHOOK_ALLOWED_IP_RANGES`**, a CIDR list, empty by default. IP ranges only, never hostnames.
- **Link-local stays blocked even when listed** (`169.254.0.0/16`, `fe80::/10`), which covers the cloud metadata services.
- **The variable is ignored on the cloud instance** (`NEXT_PUBLIC_IS_CLOUD=true`), so a misconfiguration cannot open Faster Fixes' own network.
- **Accepted URLs**: `https:` only on cloud, `http:` too on a self-hosted instance; any port; no credentials in the URL.
- **Registration runs a courtesy check** (scheme, credentials, non-public IP literals, a DNS resolution). It is not the control, and a DNS failure does not block saving.
- **A blocked Attempt is an ordinary failed Attempt**: it follows the retry schedule and counts toward **Disabled**.

## Alternatives considered

- **Validating the URL at registration only.** Rejected: DNS rebinding defeats it.
- **`undici` as a direct dependency with our own `net.BlockList` in its connector.** Rejected: it keeps `fetch`, but the range list and its tests become ours to maintain, and the undici major is constrained by the Node version.
- **An egress proxy such as Smokescreen.** Rejected: extra infrastructure on the cloud and on every self-hosted instance.
- **A hostname allowlist for self-hosted.** Rejected: it reopens rebinding.
- **A targeted deny-list of dangerous ranges.** Rejected: a range forgotten is a range open.

## Consequences

- The Delivery client is the one place in the app that sends a request with `node:https` instead of `fetch`. Moving it back to `fetch` removes the protection.
- The operator allowlist goes through the library's `allowPrivateIPAddress` with a `filter` that accepts a unicast address or one inside the configured ranges, and never a link-local one.
- A developer on the cloud tests against a tunnel; a local or self-hosted instance sets `WEBHOOK_ALLOWED_IP_RANGES=127.0.0.1/32`, which is also how the tests reach a loopback server.
- The address a blocked URL resolved to is never shown to the customer.
