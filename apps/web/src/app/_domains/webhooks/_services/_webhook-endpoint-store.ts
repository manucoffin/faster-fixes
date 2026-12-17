import type { SigningSecretState } from "../_types/signing-secret";
import type { WebhookEndpointDisabledCause } from "../_types/webhook-endpoint-disabled-cause";

/** A Webhook endpoint as the management services read it. Never a secret. */
export type StoredWebhookEndpoint = {
  id: string;
  organizationId: string;
  url: string;
  description: string | null;
  /** As stored: the services keep only the types of the catalogue. */
  eventTypes: string[];
  coversAllProjects: boolean;
  /** The Projects of the chosen list, ignored when it covers every Project. */
  projects: { id: string; name: string }[];
  /** The shape of the body it receives. Version 1 ends with REST API v1. */
  payloadVersion: number;
  disabledAt: Date | null;
  disabledCause: string | null;
  /** The User who disabled it, null when not Disabled or when the User is gone. */
  disabledBy: { id: string; name: string } | null;
  /**
   * The API token that disabled it, null when not Disabled or disabled
   * otherwise. `id` is null once the token is deleted; the name is a copy.
   */
  disabledByToken: { id: string | null; name: string } | null;
  /** Health: the start of the current failure streak, null when not failing. */
  failingSince: Date | null;
  /** Health: whether the "first failed Delivery" email went out for the streak. */
  failureEmailSent: boolean;
  createdAt: Date;
  /** Moves on any write to the row, health included. */
  updatedAt: Date;
};

/** The order of a page of endpoints, tie-broken by id. */
export type WebhookEndpointPageSort = {
  field: "createdAt" | "updatedAt";
  direction: "asc" | "desc";
};

/** Where the previous page stopped: the last row's sort value and id. */
export type WebhookEndpointPagePosition = { value: Date; id: string };

/** What a new endpoint is stored with, its first Signing secret included. */
export type NewWebhookEndpoint = {
  organizationId: string;
  url: string;
  description: string | null;
  eventTypes: string[];
  coversAllProjects: boolean;
  /** Empty when it covers every Project. */
  projectIds: string[];
  /** The shape of the body it receives, fixed for the endpoint's life. */
  payloadVersion: number;
  /** The Member who registered it; `null` through the API. */
  createdById: string | null;
  createdAt: Date;
  /** The first Signing secret, already encrypted. */
  secretEncrypted: string;
};

/** Disabled on purpose, by a Member or an API token, with a copy of its name. */
export type WebhookEndpointDisabling = {
  disabledAt: Date;
  disabledById: string | null;
  disabledByToken: { id: string; name: string } | null;
};

/** What an edit replaces: the destination, never the secret. */
export type WebhookEndpointChanges = {
  url: string;
  description: string | null;
  eventTypes: string[];
  coversAllProjects: boolean;
  /** Replaces the chosen list. Empty when it covers every Project. */
  projectIds: string[];
  /**
   * Absent to leave the Disabled state; `enabled` clears it and resets the
   * health fields, as `enableEndpoint` does.
   */
  state?: WebhookEndpointDisabling | "enabled";
};

/**
 * What the Webhook endpoint management services read and write. Prisma in
 * production, an in-memory fake in the tests.
 */
export type WebhookEndpointStore = {
  /** The caller's role in the Organization, null when not a Member. */
  findMemberRole(input: {
    organizationId: string;
    userId: string;
  }): Promise<string | null>;
  /** Every endpoint of the Organization, Disabled ones included, oldest first. */
  listEndpoints(organizationId: string): Promise<StoredWebhookEndpoint[]>;
  /**
   * Up to `take` endpoints of the Organization after `after` in `sort`'s
   * order, Disabled ones included.
   */
  listEndpointPage(input: {
    organizationId: string;
    sort: WebhookEndpointPageSort;
    after: WebhookEndpointPagePosition | null;
    take: number;
  }): Promise<StoredWebhookEndpoint[]>;
  /** One endpoint by id, whatever its Organization, null when it does not exist. */
  findEndpoint(endpointId: string): Promise<StoredWebhookEndpoint | null>;
  /** The endpoint's Signing secrets, without their values. */
  listSigningSecretStates(endpointId: string): Promise<SigningSecretState[]>;
  /**
   * The encrypted value of the endpoint's current Signing secret, the one
   * with no expiry, null when it has none.
   */
  findCurrentSigningSecret(endpointId: string): Promise<string | null>;
  /**
   * Applies a rotation together, or not at all: deletes `deletedIds`, sets
   * the expiry of `replacedId` and stores a new current secret.
   */
  rotateSigningSecret(input: {
    endpointId: string;
    replacedId: string | null;
    replacedExpiresAt: Date;
    deletedIds: string[];
    secretEncrypted: string;
    createdAt: Date;
  }): Promise<void>;
  /** Deletes the endpoint's Signing secrets among `secretIds`. */
  deleteSigningSecrets(input: {
    endpointId: string;
    secretIds: string[];
  }): Promise<void>;
  /** How many endpoints the Organization has, Disabled ones included. */
  countEndpoints(organizationId: string): Promise<number>;
  /** The ids among `projectIds` that are Projects of the Organization. */
  findProjectIds(input: {
    organizationId: string;
    projectIds: string[];
  }): Promise<string[]>;
  /**
   * Stores the endpoint, its coverage and its first Signing secret together,
   * or none of them.
   */
  createEndpoint(endpoint: NewWebhookEndpoint): Promise<StoredWebhookEndpoint>;
  /**
   * Replaces the endpoint's destination, its chosen list and, when `state`
   * is given, its Disabled state together, or none of them. Leaves the
   * Signing secrets, and the health fields unless it enables.
   */
  updateEndpoint(
    input: WebhookEndpointChanges & { endpointId: string },
  ): Promise<void>;
  /**
   * Deletes the endpoint with its coverage, Signing secrets, Deliveries and
   * Attempts.
   */
  deleteEndpoint(endpointId: string): Promise<void>;
  /** Marks the endpoint Disabled, with the date, the cause and the User. */
  disableEndpoint(input: {
    endpointId: string;
    disabledAt: Date;
    disabledCause: WebhookEndpointDisabledCause;
    disabledById: string | null;
  }): Promise<void>;
  /**
   * Clears the Disabled fields and resets the health fields, so the failure
   * clock restarts.
   */
  enableEndpoint(endpointId: string): Promise<void>;
};
