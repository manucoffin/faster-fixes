"use client";

// PROTOTYPE, throwaway. Variant C, "Log first": a full-width workspace
// instead of a settings card. The delivery log across every endpoint is the
// main surface, endpoints are a rail that filters it, and an endpoint's
// configuration is a strip above its log. Creation is a three-step guide in
// place that ends by verifying the receiver.
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card } from "@workspace/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { cn } from "@workspace/ui/lib/utils";
import { Check, Plus, Webhook } from "lucide-react";
import { useState } from "react";
import {
  DeliveryDetail,
  DeliveryStatus,
  EMPTY_DRAFT,
  EndpointFields,
  HealthBadge,
  HealthDot,
  HealthNotice,
  isDraftValid,
  PlanNotice,
  ResponseCode,
  SigningSecret,
  TestEventControl,
} from "./webhooks-prototype-parts.client";
import {
  describeProjects,
  formatRelative,
  formatTime,
  useWebhooksPrototype,
  type Endpoint,
  type EndpointDraft,
  type WebhooksPrototype,
} from "./webhooks-prototype-store";

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

const STEPS = ["Destination", "Events", "Verify"] as const;

type CreateGuideProps = {
  proto: WebhooksPrototype;
  onDone: (endpointId: string | null) => void;
};

function CreateGuide({ proto, onDone }: CreateGuideProps) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<EndpointDraft>(EMPTY_DRAFT);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const created = proto.endpoints.find((e) => e.id === createdId);
  const verified = proto.deliveries.some(
    (d) => d.endpointId === createdId && d.status === "succeeded",
  );
  const urlValid = isDraftValid({ ...draft, eventTypes: ["feedback.created"] });

  return (
    <div className="flex flex-col gap-6 p-6">
      <ol className="flex items-center gap-3 text-sm">
        {STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                "flex size-5 items-center justify-center rounded-full border text-xs",
                index < step &&
                  "border-transparent bg-primary text-primary-foreground",
                index === step && "border-foreground",
                index > step && "text-muted-foreground",
              )}
            >
              {index < step ? <Check className="size-3" /> : index + 1}
            </span>
            <span className={cn(index !== step && "text-muted-foreground")}>
              {label}
            </span>
            {index < STEPS.length - 1 && (
              <span className="h-px w-8 bg-border" />
            )}
          </li>
        ))}
      </ol>

      <div className="max-w-lg">
        {step === 0 && (
          <EndpointFields
            draft={draft}
            onChange={setDraft}
            idPrefix="c-create"
            sections={["url"]}
          />
        )}
        {step === 1 && (
          <EndpointFields
            draft={draft}
            onChange={setDraft}
            idPrefix="c-create"
            sections={["events", "projects"]}
          />
        )}
        {step === 2 && created && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">
                1. Copy the Signing secret
              </span>
              <SigningSecret endpoint={created} proto={proto} defaultRevealed />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">2. Send a test event</span>
              <TestEventControl endpoint={created} proto={proto} />
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        {step === 0 && (
          <Button disabled={!urlValid} onClick={() => setStep(1)}>
            Continue
          </Button>
        )}
        {step === 1 && (
          <>
            <Button
              disabled={!isDraftValid(draft)}
              onClick={() => {
                setCreatedId(proto.createEndpoint(draft).id);
                setStep(2);
              }}
            >
              Add endpoint
            </Button>
            <Button variant="outline" onClick={() => setStep(0)}>
              Back
            </Button>
          </>
        )}
        {step === 2 ? (
          <Button
            variant={verified ? "default" : "outline"}
            onClick={() => onDone(createdId)}
          >
            {verified ? "Done" : "Skip for now"}
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => onDone(null)}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

type EndpointStripProps = {
  endpoint: Endpoint;
  proto: WebhooksPrototype;
  onDeleted: () => void;
};

function EndpointStrip({ endpoint, proto, onDeleted }: EndpointStripProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EndpointDraft>(endpoint);

  return (
    <div className="flex flex-col gap-4 border-b p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            <code className="truncate text-sm font-medium">{endpoint.url}</code>
            <HealthBadge endpoint={endpoint} />
          </div>
          <span className="text-xs text-muted-foreground">
            {endpoint.description ? `${endpoint.description} · ` : ""}
            {endpoint.eventTypes.join(", ")} ·{" "}
            {describeProjects(endpoint.projectIds)}
          </span>
        </div>
        <div className="flex gap-2">
          {!proto.isFreePlan && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEditing((v) => !v)}
              >
                {editing ? "Close" : "Edit"}
              </Button>
              {!endpoint.disabled && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => proto.disableEndpoint(endpoint.id)}
                >
                  Disable
                </Button>
              )}
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={() => {
              proto.deleteEndpoint(endpoint.id);
              onDeleted();
            }}
          >
            Delete
          </Button>
        </div>
      </div>

      {!proto.isFreePlan && (
        <HealthNotice
          endpoint={endpoint}
          onEnable={() => proto.enableEndpoint(endpoint.id)}
        />
      )}

      {editing ? (
        <div className="flex max-w-lg flex-col gap-4">
          <EndpointFields draft={draft} onChange={setDraft} idPrefix="c-edit" />
          <div>
            <Button
              size="sm"
              disabled={!isDraftValid(draft)}
              onClick={() => {
                proto.updateEndpoint(endpoint.id, draft);
                setEditing(false);
              }}
            >
              Save changes
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium">Signing secret</span>
            <SigningSecret endpoint={endpoint} proto={proto} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium">Test</span>
            <TestEventControl endpoint={endpoint} proto={proto} />
          </div>
        </div>
      )}
    </div>
  );
}

export function VariantC() {
  const proto = useWebhooksPrototype();
  // null is "All endpoints"; "new" is the creation guide.
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyFailing, setOnlyFailing] = useState(false);
  const [openDeliveryId, setOpenDeliveryId] = useState<string | null>(null);
  const endpoint = proto.endpoints.find((e) => e.id === selected);
  const deliveries = proto.deliveries
    .filter((d) => !endpoint || d.endpointId === endpoint.id)
    .filter((d) => !onlyFailing || d.status !== "succeeded");

  const railItem = (active: boolean) =>
    cn(
      "flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-muted/60",
      active && "bg-muted font-medium",
    );

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2.5 text-2xl font-bold">
            <Webhook className="size-6" />
            Webhooks
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Send a signed request to your own endpoint when feedback is
            submitted or its status changes.
          </p>
        </div>
        <Button
          size="sm"
          disabled={proto.isFreePlan}
          onClick={() => setSelected("new")}
        >
          <Plus className="size-4" />
          Add endpoint
        </Button>
      </div>

      {proto.isFreePlan && <PlanNotice />}

      <Card className="gap-0 overflow-hidden p-0">
        {selected === "new" && (
          <CreateGuide proto={proto} onDone={setSelected} />
        )}
        {selected !== "new" && proto.endpoints.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Webhook />
              </EmptyMedia>
              <EmptyTitle>No webhook endpoints</EmptyTitle>
              <EmptyDescription>
                Add an endpoint to be notified when feedback is submitted or its
                status changes.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {selected !== "new" && proto.endpoints.length > 0 && (
          <div className="grid md:grid-cols-[17rem_1fr]">
            <nav className="flex flex-col gap-0.5 border-b p-3 md:border-r md:border-b-0">
              <button
                type="button"
                className={railItem(selected === null)}
                onClick={() => setSelected(null)}
              >
                All endpoints
                <span className="ml-auto text-xs font-normal text-muted-foreground">
                  {proto.endpoints.length} of 20
                </span>
              </button>
              {proto.endpoints.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={railItem(selected === item.id)}
                  onClick={() => setSelected(item.id)}
                >
                  <HealthDot endpoint={item} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-mono text-xs">
                      {hostOf(item.url)}
                    </span>
                    {item.description && (
                      <span className="truncate text-xs font-normal text-muted-foreground">
                        {item.description}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </nav>

            <div className="flex min-w-0 flex-col">
              {endpoint && (
                <EndpointStrip
                  key={endpoint.id}
                  endpoint={endpoint}
                  proto={proto}
                  onDeleted={() => setSelected(null)}
                />
              )}

              <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
                <span className="text-sm font-medium">
                  Deliveries
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    Kept for 30 days.
                  </span>
                </span>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant={onlyFailing ? "ghost" : "secondary"}
                    onClick={() => setOnlyFailing(false)}
                  >
                    All
                  </Button>
                  <Button
                    size="sm"
                    variant={onlyFailing ? "secondary" : "ghost"}
                    onClick={() => setOnlyFailing(true)}
                  >
                    Not delivered
                  </Button>
                </div>
              </div>

              {deliveries.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">
                  No deliveries to show.
                </p>
              ) : (
                deliveries.map((delivery) => {
                  const target = proto.endpoints.find(
                    (e) => e.id === delivery.endpointId,
                  );
                  if (!target) return null;
                  const lastAttempt = delivery.attempts.at(-1);
                  const isOpen = delivery.id === openDeliveryId;
                  return (
                    <div key={delivery.id} className="border-b last:border-b-0">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDeliveryId(isOpen ? null : delivery.id)
                        }
                        className={cn(
                          "grid w-full grid-cols-[6.5rem_1fr_auto] items-center gap-3 px-5 py-2.5 text-left hover:bg-muted/40",
                          isOpen && "bg-muted/40",
                        )}
                      >
                        <DeliveryStatus delivery={delivery} />
                        <span className="flex min-w-0 items-center gap-2">
                          <code className="text-xs">{delivery.eventType}</code>
                          {delivery.isTest && (
                            <Badge variant="secondary" className="font-normal">
                              Test
                            </Badge>
                          )}
                          {!endpoint && (
                            <span className="truncate text-xs text-muted-foreground">
                              to {hostOf(target.url)}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-3 text-xs text-muted-foreground">
                          {delivery.attempts.length > 1 &&
                            `${delivery.attempts.length} attempts`}
                          {lastAttempt && (
                            <ResponseCode attempt={lastAttempt} />
                          )}
                          <span
                            className="w-16 text-right"
                            title={formatTime(delivery.createdAt)}
                          >
                            {formatRelative(delivery.createdAt)}
                          </span>
                        </span>
                      </button>
                      {isOpen && (
                        <div className="border-t bg-muted/20 p-5">
                          <DeliveryDetail
                            delivery={delivery}
                            endpoint={target}
                            proto={proto}
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
