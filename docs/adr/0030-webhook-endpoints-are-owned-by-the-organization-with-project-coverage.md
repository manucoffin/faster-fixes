# ADR-0030: A Webhook endpoint is owned by the Organization and covers Projects, it is not owned by a Project

- **Status**: Accepted
- **Date**: 2026-12-04

## Context

A **Webhook endpoint** is a URL a customer registers so Faster Fixes calls it when something happens to a Feedback. Everything else that routes Feedback out of Faster Fixes hangs off a Project: a Project link ties one Project to one Tracker destination or Notification channel. The obvious shape for a Webhook endpoint was the same one.

The customers who asked for webhooks are agencies running one Project per client. They feed one internal tool from all of them, and some also want one client's Feedback sent to that client's server (issue #631).

## Decision

- **The Organization owns a Webhook endpoint**, like an Installation or an API token. An Organization can have several.
- **Each endpoint carries its Project coverage**: either every Project of the Organization, future ones included, or a chosen list.
- **Each endpoint picks its Webhook event types explicitly.** There is no "all" option, so a type added to the catalogue later never reaches an existing endpoint.
- **Only `owner` and `admin` manage and see endpoints**, their Signing secret and their Deliveries, the same roles that connect an Integration. The `member` role sees nothing, since a payload can carry Feedback from every Project.
- **An endpoint belongs to the Organization, not to its creator.** A creator who is demoted or leaves changes nothing.
- **Coverage never widens by itself.** A deleted Project leaves the list silently; an endpoint whose list becomes empty stays, receives nothing, and the screen says so.
- **No backfill.** An endpoint registered or widened later is never sent earlier Webhook events.

## Alternatives considered

- **A Webhook endpoint owned by a Project**, like a Project link. Rejected: an agency with 30 Projects would register the same URL 30 times, and every new Project would stay silent until someone remembered to add it.
- **Organization-owned with no Project filter.** Rejected: an agency could not send one client's Feedback to that client's server without sending everyone else's too.
- **Falling back to "every Project" when the list empties.** Rejected: it would send other clients' Feedback to one client's server.

## Consequences

- A Webhook endpoint has no link to an Installation or a Project link and sits outside **Integrations** in the domain, although its screen is a "Webhooks" section of the Integrations page.
- Publication resolves the endpoints of a Webhook event from the Organization, then filters by Webhook event type and Project coverage. No per-Project setting exists and the Project settings show nothing about webhooks.
- Moving to Project-owned endpoints later would mean splitting every existing endpoint, with its Signing secret and its history, so this shape is fixed once customers have endpoints.
