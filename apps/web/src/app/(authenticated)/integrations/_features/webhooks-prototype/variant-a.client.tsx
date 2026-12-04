"use client";

// PROTOTYPE, throwaway. Variant A, "Dedicated page": the Integrations card
// stays a compact list, and each endpoint opens its own page with a
// Deliveries tab and a Settings tab. Creation is a dialog that ends on the
// Signing secret.
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { ChevronRight, MoreHorizontal, Plus, Webhook } from "lucide-react";
import { Fragment, useState } from "react";
import { usePrototypeParams } from "./use-prototype-params";
import {
  DeliveryDetail,
  DeliveryStatus,
  EMPTY_DRAFT,
  EndpointFields,
  HealthBadge,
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

type CreateDialogProps = { proto: WebhooksPrototype };

function CreateDialog({ proto }: CreateDialogProps) {
  const params = usePrototypeParams();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EndpointDraft>(EMPTY_DRAFT);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const created = proto.endpoints.find((e) => e.id === createdId);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setDraft(EMPTY_DRAFT);
          setCreatedId(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          disabled={proto.isFreePlan}
        >
          <Plus className="size-4" />
          Add endpoint
        </Button>
      </DialogTrigger>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Endpoint added</DialogTitle>
              <DialogDescription>
                Use this Signing secret to verify that requests come from Faster
                Fixes. You can read it again from the endpoint page.
              </DialogDescription>
            </DialogHeader>
            <SigningSecret endpoint={created} proto={proto} defaultRevealed />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Check your receiver</span>
              <TestEventControl endpoint={created} proto={proto} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Done
              </Button>
              <Button onClick={() => params.set({ endpoint: created.id })}>
                Open endpoint
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add webhook endpoint</DialogTitle>
              <DialogDescription>
                Faster Fixes sends a signed POST request to this URL when one of
                the selected events occurs.
              </DialogDescription>
            </DialogHeader>
            <EndpointFields
              draft={draft}
              onChange={setDraft}
              idPrefix="a-create"
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!isDraftValid(draft)}
                onClick={() => setCreatedId(proto.createEndpoint(draft).id)}
              >
                Add endpoint
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The card content inside the "Webhooks" section of the Integrations page. */
export function VariantAList() {
  const proto = useWebhooksPrototype();
  const params = usePrototypeParams();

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
          <CreateDialog proto={proto} />
        </Empty>
      ) : (
        <>
          <div className="flex flex-col divide-y">
            {proto.endpoints.map((endpoint) => (
              <button
                key={endpoint.id}
                type="button"
                onClick={() => params.set({ endpoint: endpoint.id })}
                className="group flex items-center gap-3 py-3 text-left"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <code className="truncate text-sm">{endpoint.url}</code>
                  <span className="truncate text-xs text-muted-foreground">
                    {endpoint.eventTypes.length === 2
                      ? "All events"
                      : endpoint.eventTypes.join(", ")}
                    {" · "}
                    {describeProjects(endpoint.projectIds)}
                  </span>
                </div>
                <HealthBadge endpoint={endpoint} />
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
          <CreateDialog proto={proto} />
        </>
      )}
    </div>
  );
}

type SettingsRowProps = {
  title: string;
  description: string;
  children: React.ReactNode;
};

function SettingsRow({ title, description, children }: SettingsRowProps) {
  return (
    <div className="grid gap-4 border-b py-6 last:border-b-0 md:grid-cols-[16rem_1fr]">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="max-w-lg">{children}</div>
    </div>
  );
}

type SettingsTabProps = { endpoint: Endpoint; proto: WebhooksPrototype };

function SettingsTab({ endpoint, proto }: SettingsTabProps) {
  const params = usePrototypeParams();
  const [draft, setDraft] = useState<EndpointDraft>(endpoint);
  const isDirty =
    JSON.stringify([
      draft.url,
      draft.description,
      draft.eventTypes,
      draft.projectIds,
    ]) !==
    JSON.stringify([
      endpoint.url,
      endpoint.description,
      endpoint.eventTypes,
      endpoint.projectIds,
    ]);

  return (
    <div className="flex flex-col">
      <SettingsRow
        title="Destination"
        description="Where requests are sent, and what triggers them."
      >
        <fieldset disabled={proto.isFreePlan} className="flex flex-col gap-4">
          <EndpointFields draft={draft} onChange={setDraft} idPrefix="a-edit" />
          <div>
            <Button
              size="sm"
              disabled={!isDirty || !isDraftValid(draft)}
              onClick={() => proto.updateEndpoint(endpoint.id, draft)}
            >
              Save changes
            </Button>
          </div>
        </fieldset>
      </SettingsRow>
      <SettingsRow
        title="Signing secret"
        description="Verify the signature of each request with this secret."
      >
        <SigningSecret endpoint={endpoint} proto={proto} />
      </SettingsRow>
      <SettingsRow
        title="Delete endpoint"
        description="Removes the endpoint and its delivery history."
      >
        <Button
          variant="destructive"
          size="sm"
          onClick={() => {
            proto.deleteEndpoint(endpoint.id);
            params.set({ endpoint: null });
          }}
        >
          Delete endpoint
        </Button>
      </SettingsRow>
    </div>
  );
}

type VariantADetailProps = { endpointId: string };

/** The dedicated endpoint page. */
export function VariantADetail({ endpointId }: VariantADetailProps) {
  const proto = useWebhooksPrototype();
  const params = usePrototypeParams();
  const [openDeliveryId, setOpenDeliveryId] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const endpoint = proto.endpoints.find((e) => e.id === endpointId);

  if (!endpoint) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Endpoint not found</EmptyTitle>
          <EmptyDescription>
            This webhook endpoint no longer exists.
          </EmptyDescription>
        </EmptyHeader>
        <Button
          variant="outline"
          onClick={() => params.set({ endpoint: null })}
        >
          Back to Integrations
        </Button>
      </Empty>
    );
  }

  const deliveries = proto.deliveries.filter(
    (d) => d.endpointId === endpoint.id,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <h1 className="truncate font-mono text-lg font-medium">
              {endpoint.url}
            </h1>
            <HealthBadge endpoint={endpoint} />
          </div>
          <p className="text-sm text-muted-foreground">
            {endpoint.description ? `${endpoint.description} · ` : ""}
            {endpoint.eventTypes.join(", ")} ·{" "}
            {describeProjects(endpoint.projectIds)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={testOpen} onOpenChange={setTestOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={proto.isFreePlan}>
                Send test event
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send test event</DialogTitle>
                <DialogDescription>
                  The request appears in the delivery log, marked as a test.
                </DialogDescription>
              </DialogHeader>
              <TestEventControl
                endpoint={endpoint}
                proto={proto}
                onSent={(delivery) => setOpenDeliveryId(delivery.id)}
              />
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="size-8">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {endpoint.disabled ? (
                <DropdownMenuItem
                  disabled={proto.isFreePlan}
                  onClick={() => proto.enableEndpoint(endpoint.id)}
                >
                  Enable endpoint
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  disabled={proto.isFreePlan}
                  onClick={() => proto.disableEndpoint(endpoint.id)}
                >
                  Disable endpoint
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  proto.deleteEndpoint(endpoint.id);
                  params.set({ endpoint: null });
                }}
              >
                Delete endpoint
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {proto.isFreePlan ? (
        <PlanNotice />
      ) : (
        <HealthNotice
          endpoint={endpoint}
          onEnable={() => proto.enableEndpoint(endpoint.id)}
        />
      )}

      <Tabs defaultValue="deliveries">
        <TabsList>
          <TabsTrigger value="deliveries">Deliveries</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="deliveries" className="flex flex-col gap-3">
          {deliveries.length === 0 ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>No deliveries yet</EmptyTitle>
                <EmptyDescription>
                  Deliveries appear here once an event occurs. Send a test event
                  to see one now.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead>Last response</TableHead>
                    <TableHead>Attempts</TableHead>
                    <TableHead className="text-right">Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {deliveries.map((delivery) => {
                    const lastAttempt = delivery.attempts.at(-1);
                    const isOpen = delivery.id === openDeliveryId;
                    return (
                      <Fragment key={delivery.id}>
                        <TableRow
                          className="cursor-pointer"
                          data-state={isOpen ? "selected" : undefined}
                          onClick={() =>
                            setOpenDeliveryId(isOpen ? null : delivery.id)
                          }
                        >
                          <TableCell>
                            <DeliveryStatus delivery={delivery} />
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-2">
                              <code className="text-xs">
                                {delivery.eventType}
                              </code>
                              {delivery.isTest && (
                                <Badge
                                  variant="secondary"
                                  className="font-normal"
                                >
                                  Test
                                </Badge>
                              )}
                            </span>
                          </TableCell>
                          <TableCell>
                            {lastAttempt && (
                              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                <ResponseCode attempt={lastAttempt} />
                                {lastAttempt.durationMs} ms
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {delivery.attempts.length}
                          </TableCell>
                          <TableCell
                            className="text-right text-xs text-muted-foreground"
                            title={formatTime(delivery.createdAt)}
                          >
                            {formatRelative(delivery.createdAt)}
                          </TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow className="hover:bg-transparent">
                            <TableCell
                              colSpan={5}
                              className="bg-muted/20 p-4 whitespace-normal"
                            >
                              <DeliveryDetail
                                delivery={delivery}
                                endpoint={endpoint}
                                proto={proto}
                              />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Deliveries are kept for 30 days.
          </p>
        </TabsContent>

        <TabsContent value="settings">
          <SettingsTab key={endpoint.id} endpoint={endpoint} proto={proto} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
