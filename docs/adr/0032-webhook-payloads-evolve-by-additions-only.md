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
