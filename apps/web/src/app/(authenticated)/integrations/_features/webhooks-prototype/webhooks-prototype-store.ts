// PROTOTYPE, throwaway. In-memory state for the webhook management screen
// prototype (wayfinder ticket 643). Nothing here reaches a server or a database.
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";

export const EVENT_TYPES = [
  "feedback.created",
  "feedback.status_changed",
] as const;
export type WebhookEventType = (typeof EVENT_TYPES)[number];

export const EVENT_TYPE_HINTS: Record<WebhookEventType, string> = {
  "feedback.created": "A new Feedback is submitted.",
  "feedback.status_changed": "The Status of a Feedback changes.",
};

export const PROJECTS = [
  { id: "prj_1", name: "Marketing site" },
  { id: "prj_2", name: "Customer portal" },
  { id: "prj_3", name: "Checkout" },
] as const;

export const SCENARIOS = ["populated", "empty", "free"] as const;
type Scenario = (typeof SCENARIOS)[number];

export type Attempt = {
  id: string;
  at: string;
  kind: "automatic" | "manual";
  statusCode: number | null;
  durationMs: number;
  // Set when no HTTP response came back (timeout, blocked destination, TLS).
  error: string | null;
  responseExcerpt: string;
};

export type Delivery = {
  id: string;
  endpointId: string;
  eventId: string;
  eventType: WebhookEventType;
  isTest: boolean;
  createdAt: string;
  status: "succeeded" | "retrying" | "failed";
  nextAttemptAt: string | null;
  attempts: Attempt[];
};

export type Endpoint = {
  id: string;
  url: string;
  description: string;
  eventTypes: WebhookEventType[];
  // "all" covers future Projects too.
  projectIds: "all" | string[];
  createdAt: string;
  failingSince: string | null;
  disabled: { by: "user" | "system"; at: string } | null;
  secret: string;
  previousSecretExpiresAt: string | null;
};

export type EndpointDraft = Pick<
  Endpoint,
  "url" | "description" | "eventTypes" | "projectIds"
>;

type State = { endpoints: Endpoint[]; deliveries: Delivery[] };

// A fixed clock keeps server and client renders identical.
const NOW = Date.parse("2026-12-04T10:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW - ms).toISOString();

let sequence = 0;
const nextId = (prefix: string) => {
  sequence += 1;
  return `${prefix}_${(sequence * 7919 + 104729).toString(36)}${sequence}`;
};

const ok = (
  at: string,
  durationMs: number,
  kind: Attempt["kind"] = "automatic",
): Attempt => ({
  id: nextId("att"),
  at,
  kind,
  statusCode: 200,
  durationMs,
  error: null,
  responseExcerpt: '{"received":true}',
});

function excerptFor(statusCode: number | null) {
  if (statusCode === null) return "";
  if (statusCode === 404) {
    return "<!doctype html><html><head><title>404 Not Found</title></head><body>The hook you requested does not exist or has been turned off…";
  }
  return '{"error":"upstream unavailable","requestId":"req_81fa0c"}';
}

const failed = (
  at: string,
  statusCode: number | null,
  kind: Attempt["kind"] = "automatic",
): Attempt => ({
  id: nextId("att"),
  at,
  kind,
  statusCode,
  durationMs: statusCode === null ? 10_000 : 412,
  error: statusCode === null ? "Timed out after 10 seconds." : null,
  responseExcerpt: excerptFor(statusCode),
});

function seed(): State {
  const endpoints: Endpoint[] = [
    {
      id: "ep_acme",
      url: "https://api.acme.dev/hooks/faster-fixes",
      description: "Internal triage service",
      eventTypes: ["feedback.created", "feedback.status_changed"],
      projectIds: "all",
      createdAt: ago(41 * DAY),
      failingSince: null,
      disabled: null,
      secret: "whsec_C2FVsBQIhrscChlQIMV8R2sWl1Pq3yWU",
      previousSecretExpiresAt: null,
    },
    {
      id: "ep_zapier",
      url: "https://hooks.zapier.com/hooks/catch/1830291/b7xk2q/",
      description: "Zap: new Feedback to Notion",
      eventTypes: ["feedback.created"],
      projectIds: ["prj_1", "prj_3"],
      createdAt: ago(12 * DAY),
      failingSince: ago(2 * DAY + 3 * HOUR),
      disabled: null,
      secret: "whsec_9mTqkL0aXv4hYp2JdEw7uRzB6nGs1cFo",
      previousSecretExpiresAt: null,
    },
    {
      id: "ep_staging",
      url: "https://staging.acme.dev/webhooks/ff",
      description: "",
      eventTypes: ["feedback.status_changed"],
      projectIds: "all",
      createdAt: ago(63 * DAY),
      failingSince: ago(9 * DAY),
      disabled: { by: "system", at: ago(4 * DAY) },
      secret: "whsec_Hd81nQpZr5tYw0LkVb3xMc7eJs2aUfGi",
      previousSecretExpiresAt: null,
    },
  ];

  const delivery = (
    endpointId: string,
    eventType: WebhookEventType,
    createdAt: string,
    status: Delivery["status"],
    attempts: Attempt[],
    nextAttemptAt: string | null = null,
  ): Delivery => ({
    id: nextId("dlv"),
    endpointId,
    eventId: nextId("evt"),
    eventType,
    isTest: false,
    createdAt,
    status,
    nextAttemptAt,
    attempts,
  });

  const deliveries: Delivery[] = [
    delivery("ep_acme", "feedback.created", ago(4 * MINUTE), "succeeded", [
      ok(ago(4 * MINUTE), 182),
    ]),
    delivery(
      "ep_zapier",
      "feedback.created",
      ago(4 * MINUTE),
      "retrying",
      [failed(ago(4 * MINUTE), 404), failed(ago(4 * MINUTE - 5000), 404)],
      new Date(NOW + MINUTE).toISOString(),
    ),
    delivery(
      "ep_acme",
      "feedback.status_changed",
      ago(38 * MINUTE),
      "succeeded",
      [failed(ago(43 * MINUTE), 503), ok(ago(38 * MINUTE), 240)],
    ),
    delivery("ep_acme", "feedback.status_changed", ago(3 * HOUR), "succeeded", [
      ok(ago(3 * HOUR), 164),
    ]),
    delivery(
      "ep_zapier",
      "feedback.created",
      ago(6 * HOUR),
      "retrying",
      [
        failed(ago(6 * HOUR), 404),
        failed(ago(6 * HOUR - 5000), 404),
        failed(ago(6 * HOUR - 5 * MINUTE), 404),
        failed(ago(5 * HOUR + 25 * MINUTE), 404),
        failed(ago(3 * HOUR + 25 * MINUTE), 404),
      ],
      new Date(NOW + 85 * MINUTE).toISOString(),
    ),
    delivery("ep_acme", "feedback.created", ago(22 * HOUR), "succeeded", [
      ok(ago(22 * HOUR), 201),
    ]),
    delivery(
      "ep_zapier",
      "feedback.created",
      ago(2 * DAY + 3 * HOUR),
      "failed",
      [
        failed(ago(2 * DAY + 3 * HOUR), 404),
        failed(ago(2 * DAY + 3 * HOUR - 5000), 404),
        failed(ago(2 * DAY + 3 * HOUR - 5 * MINUTE), 404),
        failed(ago(2 * DAY + 2 * HOUR + 25 * MINUTE), 404),
        failed(ago(2 * DAY + 25 * MINUTE), 404),
        failed(ago(DAY + 19 * HOUR + 25 * MINUTE), 404),
        failed(ago(DAY + 9 * HOUR + 25 * MINUTE), 404),
        failed(ago(23 * HOUR + 25 * MINUTE), 404),
      ],
    ),
    delivery("ep_zapier", "feedback.created", ago(3 * DAY), "succeeded", [
      ok(ago(3 * DAY), 318),
    ]),
    delivery("ep_staging", "feedback.status_changed", ago(5 * DAY), "failed", [
      failed(ago(5 * DAY), null),
      failed(ago(5 * DAY - 5000), null),
      failed(ago(5 * DAY - 5 * MINUTE), null),
      failed(ago(5 * DAY - 35 * MINUTE), null),
      failed(ago(5 * DAY - 2 * HOUR - 35 * MINUTE), null),
      failed(ago(5 * DAY - 7 * HOUR - 35 * MINUTE), null),
      failed(ago(5 * DAY - 17 * HOUR - 35 * MINUTE), null),
      failed(ago(4 * DAY - 3 * HOUR - 35 * MINUTE), null),
    ]),
  ];

  return { endpoints, deliveries };
}

const states: Record<Scenario, State> = {
  populated: seed(),
  empty: { endpoints: [], deliveries: [] },
  free: seed(),
};

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function update(scenario: Scenario, recipe: (state: State) => State) {
  states[scenario] = recipe(states[scenario]);
  listeners.forEach((listener) => listener());
}

const generateSecret = () =>
  `whsec_${Array.from({ length: 32 }, (_, i) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"[(sequence * 31 + i * 17 + Date.now()) % 56]).join("")}`;

type EndpointHealth = "active" | "failing" | "disabled";

export function getHealth(endpoint: Endpoint): EndpointHealth {
  if (endpoint.disabled) return "disabled";
  return endpoint.failingSince ? "failing" : "active";
}

export function useWebhooksPrototype() {
  const searchParams = useSearchParams();
  const param = searchParams.get("scenario");
  const scenario: Scenario = SCENARIOS.find((s) => s === param) ?? "populated";
  const state = useSyncExternalStore(
    subscribe,
    () => states[scenario],
    () => states[scenario],
  );

  const mapEndpoint = (id: string, recipe: (endpoint: Endpoint) => Endpoint) =>
    update(scenario, (s) => ({
      ...s,
      endpoints: s.endpoints.map((e) => (e.id === id ? recipe(e) : e)),
    }));

  // A stand-in for the receiver: a URL containing "fail", or an endpoint
  // already failing, answers 404.
  const attemptFor = (endpoint: Endpoint, kind: Attempt["kind"]) => {
    const at = new Date().toISOString();
    return endpoint.failingSince || endpoint.url.includes("fail")
      ? failed(at, 404, kind)
      : ok(at, 150 + ((sequence * 37) % 200), kind);
  };

  return {
    scenario,
    // On Free the endpoints keep their state, are sent nothing, and allow read and delete only.
    isFreePlan: scenario === "free",
    endpoints: state.endpoints,
    deliveries: state.deliveries,

    createEndpoint(draft: EndpointDraft) {
      const endpoint: Endpoint = {
        ...draft,
        id: nextId("ep"),
        createdAt: new Date().toISOString(),
        failingSince: null,
        disabled: null,
        secret: generateSecret(),
        previousSecretExpiresAt: null,
      };
      update(scenario, (s) => ({
        ...s,
        endpoints: [...s.endpoints, endpoint],
      }));
      return endpoint;
    },

    updateEndpoint(id: string, draft: EndpointDraft) {
      mapEndpoint(id, (e) => ({ ...e, ...draft }));
    },

    deleteEndpoint(id: string) {
      update(scenario, (s) => ({
        endpoints: s.endpoints.filter((e) => e.id !== id),
        deliveries: s.deliveries.filter((d) => d.endpointId !== id),
      }));
    },

    disableEndpoint(id: string) {
      mapEndpoint(id, (e) => ({
        ...e,
        disabled: { by: "user", at: new Date().toISOString() },
      }));
    },

    // Enabling clears the failure clock: the endpoint gets a fresh 5 days.
    enableEndpoint(id: string) {
      mapEndpoint(id, (e) => ({ ...e, disabled: null, failingSince: null }));
    },

    rotateSecret(id: string) {
      mapEndpoint(id, (e) => ({
        ...e,
        secret: generateSecret(),
        previousSecretExpiresAt: new Date(Date.now() + DAY).toISOString(),
      }));
    },

    expirePreviousSecret(id: string) {
      mapEndpoint(id, (e) => ({ ...e, previousSecretExpiresAt: null }));
    },

    sendTestEvent(endpointId: string, eventType: WebhookEventType) {
      const endpoint = states[scenario].endpoints.find(
        (e) => e.id === endpointId,
      );
      if (!endpoint) return null;
      const attempt = attemptFor(endpoint, "manual");
      const delivery: Delivery = {
        id: nextId("dlv"),
        endpointId,
        eventId: nextId("evt_test"),
        eventType,
        isTest: true,
        createdAt: attempt.at,
        // A test event is a single Attempt, never retried.
        status: attempt.statusCode === 200 ? "succeeded" : "failed",
        nextAttemptAt: null,
        attempts: [attempt],
      };
      update(scenario, (s) => ({
        ...s,
        deliveries: [delivery, ...s.deliveries],
      }));
      return delivery;
    },

    redeliver(deliveryId: string) {
      update(scenario, (s) => ({
        ...s,
        deliveries: s.deliveries.map((d) => {
          if (d.id !== deliveryId) return d;
          const endpoint = s.endpoints.find((e) => e.id === d.endpointId);
          if (!endpoint) return d;
          const attempt = attemptFor(endpoint, "manual");
          // A manual Attempt that fails leaves the automatic schedule as it was.
          const status = attempt.statusCode === 200 ? "succeeded" : d.status;
          return { ...d, attempts: [...d.attempts, attempt], status };
        }),
      }));
    },
  };
}

export type WebhooksPrototype = ReturnType<typeof useWebhooksPrototype>;

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

export const formatTime = (iso: string) =>
  `${dateFormat.format(new Date(iso))} UTC`;

export function formatRelative(iso: string) {
  // Seeded timestamps fall on a whole second of the fixed clock. Anything
  // created during the session carries milliseconds and reads as "just now".
  if (!iso.endsWith(".000Z")) return "just now";
  const diff = NOW - Date.parse(iso);
  const abs = Math.abs(diff);
  let value = `${Math.round(abs / DAY)} d`;
  if (abs < DAY) value = `${Math.round(abs / HOUR)} h`;
  if (abs < HOUR) value = `${Math.max(1, Math.round(abs / MINUTE))} min`;
  return diff < 0 ? `in ${value}` : `${value} ago`;
}

export const describeProjects = (projectIds: Endpoint["projectIds"]) =>
  projectIds === "all"
    ? "All Projects"
    : PROJECTS.filter((p) => projectIds.includes(p.id))
        .map((p) => p.name)
        .join(", ") || "No Project";

export function buildRequest(delivery: Delivery, attempt: Attempt) {
  const feedback = {
    id: delivery.isTest ? "fb_test_0000" : "fb_9x2kq7",
    status: delivery.eventType === "feedback.created" ? "new" : "in_progress",
    comment: "The submit button overlaps the footer on small screens.",
    pageUrl: "https://acme.dev/checkout",
    selector: "form#checkout > button[type=submit]",
    browserName: "Chrome",
    os: "macOS",
    reviewerName: "Dana Reyes",
    screenshotUrl: "https://app.faster-fixes.com/s/eyJhbGciOi…",
    url: "https://app.faster-fixes.com/feedback/fb_9x2kq7",
    transcript: null,
    video: null,
    createdAt: delivery.createdAt,
  };
  const body = {
    id: delivery.eventId,
    type: delivery.eventType,
    createdAt: delivery.createdAt,
    organization: { id: "org_acme", name: "Acme" },
    project: { id: "prj_3", name: "Checkout" },
    data:
      delivery.eventType === "feedback.created"
        ? { feedback }
        : { feedback, previousStatus: "new", actor: "user" },
  };
  return {
    headers: {
      "content-type": "application/json",
      "user-agent": "FasterFixes-Webhooks/1.0",
      "webhook-id": delivery.eventId,
      "webhook-timestamp": String(Math.floor(Date.parse(attempt.at) / 1000)),
      "webhook-signature": "v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=",
    },
    body: JSON.stringify(body, null, 2),
  };
}
