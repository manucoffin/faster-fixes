"use client";

// PROTOTYPE, throwaway. Variant B, "Side sheet": the User never leaves the
// Integrations page. Each row carries an on/off switch, and a wide sheet
// holds everything about one endpoint as one scroll: health, secret, test,
// deliveries, configuration. Creating an endpoint uses the same sheet, which
// then turns into the endpoint itself, so there is no separate secret step.
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { Switch } from "@workspace/ui/components/switch";
import { cn } from "@workspace/ui/lib/utils";
import { ChevronDown, Plus, Webhook } from "lucide-react";
import { useState } from "react";
import {
  DeliveryDetail,
  DeliveryStatus,
  EMPTY_DRAFT,
  EndpointFields,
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
  getHealth,
  useWebhooksPrototype,
  type Endpoint,
  type EndpointDraft,
  type WebhooksPrototype,
} from "./webhooks-prototype-store";

function summarize(endpoint: Endpoint) {
  const health = getHealth(endpoint);
  if (health === "failing") return "Failing. Still sent and retried.";
  if (health === "disabled") {
    return endpoint.disabled?.by === "system"
      ? "Disabled after 5 days of failed attempts."
      : "Disabled.";
  }
  const events =
    endpoint.eventTypes.length === 2
      ? "All events"
      : endpoint.eventTypes.join(", ");
  return `${events} · ${describeProjects(endpoint.projectIds)}`;
}

type SheetSectionProps = {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
};

function SheetSection({ title, action, children }: SheetSectionProps) {
  return (
    <section className="flex flex-col gap-3 border-t px-6 py-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

type EndpointSheetBodyProps = {
  endpoint: Endpoint;
  proto: WebhooksPrototype;
  isNew: boolean;
  onDeleted: () => void;
};

function EndpointSheetBody({
  endpoint,
  proto,
  isNew,
  onDeleted,
}: EndpointSheetBodyProps) {
  const [openDeliveryId, setOpenDeliveryId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EndpointDraft>(endpoint);
  const deliveries = proto.deliveries.filter(
    (d) => d.endpointId === endpoint.id,
  );

  return (
    <div className="flex flex-col overflow-y-auto">
      <div className="flex flex-col gap-3 px-6 pb-5">
        {isNew && deliveries.length === 0 && (
          <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            Endpoint added. Copy the Signing secret into your receiver, then
            send a test event to check it.
          </p>
        )}
        {proto.isFreePlan ? (
          <PlanNotice />
        ) : (
          <HealthNotice
            endpoint={endpoint}
            onEnable={() => proto.enableEndpoint(endpoint.id)}
          />
        )}
      </div>

      <SheetSection title="Signing secret">
        <SigningSecret
          endpoint={endpoint}
          proto={proto}
          defaultRevealed={isNew}
        />
      </SheetSection>

      <SheetSection title="Test">
        <TestEventControl
          endpoint={endpoint}
          proto={proto}
          onSent={(delivery) => setOpenDeliveryId(delivery.id)}
        />
      </SheetSection>

      <SheetSection
        title="Deliveries"
        action={
          <span className="text-xs text-muted-foreground">
            Kept for 30 days.
          </span>
        }
      >
        {deliveries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No deliveries yet.</p>
        ) : (
          <div className="flex flex-col rounded-md border">
            {deliveries.map((delivery) => {
              const lastAttempt = delivery.attempts.at(-1);
              const isOpen = delivery.id === openDeliveryId;
              return (
                <div key={delivery.id} className="border-b last:border-b-0">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDeliveryId(isOpen ? null : delivery.id)
                    }
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50"
                  >
                    <span className="w-24">
                      <DeliveryStatus delivery={delivery} />
                    </span>
                    <code className="truncate text-xs">
                      {delivery.eventType}
                    </code>
                    {delivery.isTest && (
                      <Badge variant="secondary" className="font-normal">
                        Test
                      </Badge>
                    )}
                    <span className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
                      {lastAttempt && <ResponseCode attempt={lastAttempt} />}
                      {delivery.attempts.length > 1 &&
                        `${delivery.attempts.length} attempts`}
                      <span className="w-16 text-right">
                        {formatRelative(delivery.createdAt)}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform",
                          isOpen && "rotate-180",
                        )}
                      />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="border-t bg-muted/20 p-3">
                      <DeliveryDetail
                        delivery={delivery}
                        endpoint={endpoint}
                        proto={proto}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </SheetSection>

      <SheetSection
        title="Configuration"
        action={
          !editing &&
          !proto.isFreePlan && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )
        }
      >
        {editing ? (
          <div className="flex flex-col gap-4">
            <EndpointFields
              draft={draft}
              onChange={setDraft}
              idPrefix="b-edit"
            />
            <div className="flex gap-2">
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
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft(endpoint);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted-foreground">URL</dt>
            <dd className="font-mono text-xs break-all">{endpoint.url}</dd>
            <dt className="text-muted-foreground">Events</dt>
            <dd className="font-mono text-xs">
              {endpoint.eventTypes.join(", ")}
            </dd>
            <dt className="text-muted-foreground">Projects</dt>
            <dd>{describeProjects(endpoint.projectIds)}</dd>
          </dl>
        )}
      </SheetSection>

      <SheetSection title="Delete endpoint">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Removes the endpoint and its delivery history.
          </p>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              proto.deleteEndpoint(endpoint.id);
              onDeleted();
            }}
          >
            Delete
          </Button>
        </div>
      </SheetSection>
    </div>
  );
}

export function VariantB() {
  const proto = useWebhooksPrototype();
  // "new" is the sheet in create mode.
  const [sheet, setSheet] = useState<string | null>(null);
  const [newId, setNewId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EndpointDraft>(EMPTY_DRAFT);
  const endpoint = proto.endpoints.find((e) => e.id === sheet);

  const addButton = (
    <Button
      variant="outline"
      size="sm"
      className="w-full"
      disabled={proto.isFreePlan}
      onClick={() => {
        setDraft(EMPTY_DRAFT);
        setSheet("new");
      }}
    >
      <Plus className="size-4" />
      Add endpoint
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      {proto.isFreePlan && <PlanNotice />}
      {proto.endpoints.length === 0 ? (
        <Empty className="border-none p-4">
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
          {addButton}
        </Empty>
      ) : (
        <>
          <div className="flex flex-col divide-y">
            {proto.endpoints.map((item) => {
              return (
                <div key={item.id} className="flex items-center gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => setSheet(item.id)}
                    className="flex min-w-0 flex-1 flex-col gap-0.5 text-left"
                  >
                    <span className="flex items-center gap-2">
                      <HealthDot endpoint={item} />
                      <code className="truncate text-sm hover:underline">
                        {item.url}
                      </code>
                    </span>
                    <span className="truncate pl-4 text-xs text-muted-foreground">
                      {summarize(item)}
                    </span>
                  </button>
                  <Switch
                    aria-label={
                      item.disabled ? "Enable endpoint" : "Disable endpoint"
                    }
                    checked={!item.disabled}
                    disabled={proto.isFreePlan}
                    onCheckedChange={(checked) =>
                      checked
                        ? proto.enableEndpoint(item.id)
                        : proto.disableEndpoint(item.id)
                    }
                  />
                </div>
              );
            })}
          </div>
          {addButton}
        </>
      )}

      <Sheet
        open={sheet !== null}
        onOpenChange={(open) => !open && setSheet(null)}
      >
        <SheetContent className="w-full gap-0 sm:max-w-2xl">
          {sheet === "new" ? (
            <>
              <SheetHeader className="px-6 pt-6">
                <SheetTitle>Add webhook endpoint</SheetTitle>
                <SheetDescription>
                  Faster Fixes sends a signed POST request to this URL when one
                  of the selected events occurs.
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-6 overflow-y-auto px-6 pb-6">
                <EndpointFields
                  draft={draft}
                  onChange={setDraft}
                  idPrefix="b-create"
                />
                <div className="flex gap-2">
                  <Button
                    disabled={!isDraftValid(draft)}
                    onClick={() => {
                      const created = proto.createEndpoint(draft);
                      setNewId(created.id);
                      setSheet(created.id);
                    }}
                  >
                    Add endpoint
                  </Button>
                  <Button variant="outline" onClick={() => setSheet(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </>
          ) : (
            endpoint && (
              <>
                <SheetHeader className="px-6 pt-6">
                  <SheetTitle className="flex items-center gap-2 pr-8">
                    <HealthDot endpoint={endpoint} />
                    <span className="truncate font-mono text-base">
                      {endpoint.url}
                    </span>
                  </SheetTitle>
                  <SheetDescription>
                    {endpoint.description || "Webhook endpoint."}
                  </SheetDescription>
                </SheetHeader>
                <EndpointSheetBody
                  key={endpoint.id}
                  endpoint={endpoint}
                  proto={proto}
                  isNew={endpoint.id === newId}
                  onDeleted={() => setSheet(null)}
                />
              </>
            )
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
