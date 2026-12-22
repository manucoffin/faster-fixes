# ADR-0032: Webhook payloads evolve by additions only, with no version field

- **Status**: Accepted
- **Date**: 2026-12-04

## Context

A webhook payload is a contract customers code against, and one that Faster Fixes pushes: a receiver cannot ask for the shape it wants, as an API caller can. Mature webhook products version their payloads, with a version field or a version pinned per endpoint. The first payload had to say how it will change (issue #638).

## Decision

- **A payload changes by additions only.** A new field and a new Webhook event type are never breaking. The docs tell receivers to ignore unknown keys and unknown types.
- **There is no version field in the envelope and no version pinned per Webhook endpoint.**
- **A breaking change ships as a new Webhook event type**, next to the one it replaces.
- **If pinning ever comes, every endpoint that exists then counts as version 1.**

## Alternatives considered

- **A version field in the envelope.** Rejected: with one version it carries no information, and it promises a mechanism that does not exist.
- **A version pinned per Webhook endpoint**, as Stripe does. Rejected for the first version: it means building and testing one payload builder per version, for a payload that has had no breaking change yet.

## Consequences

- A field, once published, is never removed, renamed or retyped. A value set that receivers switch on (`type`, `actor`, a Status) only grows.
- The payload builder is covered by exact JSON tests, and the docs examples are tied to it, so an accidental change is caught.
- The size fallback removes whole fields and lists them in `omitted`: a receiver already has to tolerate a missing field, which is consistent with this rule, but a field is never dropped to change the contract.
- Because a Webhook event type chosen explicitly never reaches an endpoint that did not pick it (ADR-0030), a replacement type is opt-in for existing receivers.

## Amendment 2026-12-14: a Payload version is pinned per Webhook endpoint

The public API redesign (issue #722) reverses one point above: a Webhook endpoint now has a **Payload version**, `1` or `2`, fixed when it is created. This is the pinning the decision left open, and every endpoint that existed counts as version 1, as announced.

- **Why now.** API v2 (ADR-0035) says `snake_case`, `archived` and `description`, where the payload says `camelCase`, `closed` and `comment`. The new Webhook event types include one about a Comment, in which `comment` would have meant the Feedback's Description.
- **Version 1 is today's format, frozen**: its two Webhook event types, no new type and no new field.
- **Version 2 carries the whole catalogue in the v2 representation of the resources**, with the Actor object in the envelope. The names `feedback.created` and `feedback.status_changed` are kept, which settles the Archived literal with no successor type.
- **The version never changes on an endpoint.** Moving means creating a version 2 endpoint next to the old one, running both, then deleting the old one. No Delivery changes format mid-flight, and an endpoint never receives two formats.
- From release, only version 2 endpoints are created. Version 1 ends with API v1, on the same switch (ADR-0035).
- **Inside a Payload version, the rule above holds unchanged**: additions only.

Rejected: keeping every new type in the version 1 format (the gap with v2 becomes permanent), and new types in the v2 form next to the two old ones with successors under other names (one endpoint receiving two formats).

Consequence: one payload builder per version until version 1 is removed, the cost this decision first declined to pay.
