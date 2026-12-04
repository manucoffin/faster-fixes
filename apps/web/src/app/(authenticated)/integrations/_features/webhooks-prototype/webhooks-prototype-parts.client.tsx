"use client";

// PROTOTYPE, throwaway. Small pieces the three variants share. Layout and
// hierarchy stay in each variant file.
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import {
  CircleAlert,
  CircleSlash,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Send,
} from "lucide-react";
import { useState } from "react";
import {
  buildRequest,
  EVENT_TYPE_HINTS,
  EVENT_TYPES,
  formatRelative,
  formatTime,
  getHealth,
  PROJECTS,
  type Attempt,
  type Delivery,
  type Endpoint,
  type EndpointDraft,
  type WebhookEventType,
  type WebhooksPrototype,
} from "./webhooks-prototype-store";

const DAY = 86_400_000;
const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const formatDay = (iso: string, offsetMs = 0) =>
  dayFormat.format(new Date(Date.parse(iso) + offsetMs));

const HEALTH = {
  active: { label: "Active", dot: "bg-success" },
  failing: { label: "Failing", dot: "bg-amber-500" },
  disabled: { label: "Disabled", dot: "bg-muted-foreground/50" },
} as const;

type HealthBadgeProps = { endpoint: Endpoint; className?: string };

export function HealthBadge({ endpoint, className }: HealthBadgeProps) {
  const health = HEALTH[getHealth(endpoint)];
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-normal", className)}>
      <span className={cn("size-1.5 rounded-full", health.dot)} />
      {health.label}
    </Badge>
  );
}

type HealthDotProps = { endpoint: Endpoint };

export function HealthDot({ endpoint }: HealthDotProps) {
  const health = HEALTH[getHealth(endpoint)];
  return (
    <span
      title={health.label}
      className={cn("size-2 shrink-0 rounded-full", health.dot)}
    />
  );
}

type HealthNoticeProps = {
  endpoint: Endpoint;
  onEnable?: () => void;
};

export function HealthNotice({ endpoint, onEnable }: HealthNoticeProps) {
  if (endpoint.disabled) {
    return (
      <Alert>
        <CircleSlash />
        <AlertTitle>
          {endpoint.disabled.by === "system"
            ? `Disabled by Faster Fixes on ${formatDay(endpoint.disabled.at)}.`
            : `Disabled by a member on ${formatDay(endpoint.disabled.at)}.`}
        </AlertTitle>
        <AlertDescription>
          <p>
            {endpoint.disabled.by === "system"
              ? "Every attempt failed for 5 days. "
              : ""}
            Nothing is sent to a disabled endpoint, and events that occur in the
            meantime are not sent later. You can still send a test event to
            check your receiver.
          </p>
          {onEnable && (
            <Button size="sm" className="mt-2" onClick={onEnable}>
              Enable endpoint
            </Button>
          )}
        </AlertDescription>
      </Alert>
    );
  }
  if (endpoint.failingSince) {
    return (
      <Alert>
        <CircleAlert className="text-amber-500" />
        <AlertTitle>
          Failing since {formatDay(endpoint.failingSince)}.
        </AlertTitle>
        <AlertDescription>
          Events are still sent and retried. If no attempt succeeds by{" "}
          {formatDay(endpoint.failingSince, 5 * DAY)}, the endpoint is disabled.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}

export function PlanNotice() {
  return (
    <Alert>
      <Lock />
      <AlertTitle>Webhooks are available on Pro and Agency.</AlertTitle>
      <AlertDescription>
        <p>
          Your endpoints are kept and resume on their own when you upgrade.
          Nothing is sent in the meantime.
        </p>
        <Button size="sm" className="mt-2">
          Upgrade
        </Button>
      </AlertDescription>
    </Alert>
  );
}

const DELIVERY_STATUS = {
  succeeded: { label: "Succeeded", dot: "bg-success" },
  retrying: { label: "Retrying", dot: "bg-amber-500" },
  failed: { label: "Failed", dot: "bg-destructive" },
} as const;

type DeliveryStatusProps = { delivery: Delivery };

export function DeliveryStatus({ delivery }: DeliveryStatusProps) {
  const status = DELIVERY_STATUS[delivery.status];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", status.dot)} />
      {status.label}
    </span>
  );
}

type ResponseCodeProps = { attempt: Attempt };

export function ResponseCode({ attempt }: ResponseCodeProps) {
  const isOk = attempt.statusCode !== null && attempt.statusCode < 300;
  return (
    <code
      className={cn(
        "rounded-sm px-1.5 py-0.5 text-xs",
        isOk
          ? "bg-success/10 text-success"
          : "bg-destructive/10 text-destructive",
      )}
    >
      {attempt.statusCode ?? "No response"}
    </code>
  );
}

type CodeBlockProps = { children: string; className?: string };

function CodeBlock({ children, className }: CodeBlockProps) {
  return (
    <pre
      className={cn(
        "max-h-64 overflow-auto rounded-md border bg-muted/40 p-3 text-xs leading-relaxed",
        className,
      )}
    >
      {children}
    </pre>
  );
}

type DeliveryDetailProps = {
  delivery: Delivery;
  endpoint: Endpoint;
  proto: WebhooksPrototype;
};

/** The Attempts of one Delivery, with the request and response of the selected one. */
export function DeliveryDetail({
  delivery,
  endpoint,
  proto,
}: DeliveryDetailProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const attempts = [...delivery.attempts].reverse();
  const selected = attempts.find((a) => a.id === selectedId) ?? attempts[0];
  if (!selected) return null;
  const request = buildRequest(delivery, selected);
  const canRedeliver = !endpoint.disabled && !proto.isFreePlan;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          Event <code>{delivery.eventId}</code>
          {delivery.status === "retrying" && delivery.nextAttemptAt && (
            <>
              {" · "}Next attempt {formatRelative(delivery.nextAttemptAt)} (
              {delivery.attempts.filter((a) => a.kind === "automatic").length}{" "}
              of 8)
            </>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={!canRedeliver}
          title={canRedeliver ? undefined : "Enable the endpoint to redeliver."}
          onClick={() => proto.redeliver(delivery.id)}
        >
          <RefreshCw className="size-3.5" />
          Redeliver
        </Button>
      </div>

      <div className="flex flex-col rounded-md border">
        {attempts.map((attempt, index) => (
          <button
            key={attempt.id}
            type="button"
            onClick={() => setSelectedId(attempt.id)}
            className={cn(
              "flex items-center gap-3 border-b px-3 py-2 text-left text-xs last:border-b-0 hover:bg-muted/50",
              attempt.id === selected.id && "bg-muted/60",
            )}
          >
            <span className="w-16 text-muted-foreground">
              Attempt {attempts.length - index}
            </span>
            <ResponseCode attempt={attempt} />
            <span className="text-muted-foreground">
              {attempt.durationMs} ms
            </span>
            {attempt.kind === "manual" && (
              <Badge variant="secondary" className="font-normal">
                Manual
              </Badge>
            )}
            <span className="ml-auto text-muted-foreground">
              {formatTime(attempt.at)}
            </span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-xs font-medium">Request</span>
          <CodeBlock className="max-h-28">
            {Object.entries(request.headers)
              .map(([name, value]) => `${name}: ${value}`)
              .join("\n")}
          </CodeBlock>
          <CodeBlock>{request.body}</CodeBlock>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-xs font-medium">Response</span>
          {selected.error ? (
            <p className="text-xs text-destructive">{selected.error}</p>
          ) : (
            <>
              <CodeBlock className="whitespace-pre-wrap">
                {selected.responseExcerpt}
              </CodeBlock>
              <p className="text-xs text-muted-foreground">
                The first 1 KB of the response body is kept. Response headers
                are not.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

type SigningSecretProps = {
  endpoint: Endpoint;
  proto: WebhooksPrototype;
  defaultRevealed?: boolean;
};

export function SigningSecret({
  endpoint,
  proto,
  defaultRevealed = false,
}: SigningSecretProps) {
  const [revealed, setRevealed] = useState(defaultRevealed);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1 rounded-md border bg-muted/40 py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate text-xs">
          {revealed ? endpoint.secret : `whsec_${"•".repeat(24)}`}
        </code>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={revealed ? "Hide signing secret" : "Show signing secret"}
          onClick={() => setRevealed((value) => !value)}
        >
          {revealed ? (
            <EyeOff className="size-3.5" />
          ) : (
            <Eye className="size-3.5" />
          )}
        </Button>
        <CopyButton
          content={endpoint.secret}
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Copy signing secret"
        />
      </div>
      {endpoint.previousSecretExpiresAt ? (
        <p className="text-xs text-muted-foreground">
          The previous secret stays valid for 24 hours. Requests are signed with
          both until then.{" "}
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => proto.expirePreviousSecret(endpoint.id)}
          >
            Expire it now
          </button>
        </p>
      ) : (
        !proto.isFreePlan && (
          <p className="text-xs text-muted-foreground">
            Every request is signed with this secret.{" "}
            <button
              type="button"
              className="underline underline-offset-4"
              onClick={() => proto.rotateSecret(endpoint.id)}
            >
              Rotate secret
            </button>
          </p>
        )
      )}
    </div>
  );
}

type TestEventControlProps = {
  endpoint: Endpoint;
  proto: WebhooksPrototype;
  onSent?: (delivery: Delivery) => void;
};

export function TestEventControl({
  endpoint,
  proto,
  onSent,
}: TestEventControlProps) {
  const [eventType, setEventType] = useState<WebhookEventType>(
    endpoint.eventTypes[0] ?? "feedback.created",
  );
  const [last, setLast] = useState<Delivery | null>(null);
  const lastAttempt = last?.attempts[0];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Select
          value={eventType}
          onValueChange={(value) => setEventType(value as WebhookEventType)}
        >
          <SelectTrigger size="sm" className="min-w-0 flex-1 font-mono text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EVENT_TYPES.map((type) => (
              <SelectItem key={type} value={type} className="font-mono text-xs">
                {type}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          size="sm"
          variant="outline"
          disabled={proto.isFreePlan}
          onClick={() => {
            const delivery = proto.sendTestEvent(endpoint.id, eventType);
            setLast(delivery);
            if (delivery) onSent?.(delivery);
          }}
        >
          <Send className="size-3.5" />
          Send test event
        </Button>
      </div>
      {lastAttempt ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ResponseCode attempt={lastAttempt} />
          {lastAttempt.statusCode === 200
            ? `Your endpoint answered in ${lastAttempt.durationMs} ms.`
            : "Your endpoint did not accept the test event."}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Sends a sample event built on a fictitious feedback. It is sent once
          and never retried.
        </p>
      )}
    </div>
  );
}

type EndpointFieldsProps = {
  draft: EndpointDraft;
  onChange: (draft: EndpointDraft) => void;
  idPrefix: string;
  sections?: ("url" | "events" | "projects")[];
};

export const EMPTY_DRAFT: EndpointDraft = {
  url: "",
  description: "",
  eventTypes: [],
  projectIds: "all",
};

export const isDraftValid = (draft: EndpointDraft) =>
  /^https:\/\/[^\s/]+\.[^\s]+$/.test(draft.url) &&
  draft.eventTypes.length > 0 &&
  (draft.projectIds === "all" || draft.projectIds.length > 0);

/** URL, events and Project coverage inputs. Each variant decides how to lay them out. */
export function EndpointFields({
  draft,
  onChange,
  idPrefix,
  sections = ["url", "events", "projects"],
}: EndpointFieldsProps) {
  const toggle = <T extends string>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <div className="flex flex-col gap-5">
      {sections.includes("url") && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}-url`}>Endpoint URL</Label>
            <Input
              id={`${idPrefix}-url`}
              placeholder="https://example.com/webhooks/faster-fixes"
              value={draft.url}
              onChange={(e) => onChange({ ...draft, url: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Must be a public HTTPS address.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}-description`}>
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </Label>
            <Input
              id={`${idPrefix}-description`}
              placeholder="What this endpoint is for."
              value={draft.description}
              onChange={(e) =>
                onChange({ ...draft, description: e.target.value })
              }
            />
          </div>
        </>
      )}

      {sections.includes("events") && (
        <div className="flex flex-col gap-2">
          <Label>Events</Label>
          {EVENT_TYPES.map((type) => (
            <label
              key={type}
              htmlFor={`${idPrefix}-${type}`}
              className="flex items-start gap-2.5"
            >
              <Checkbox
                id={`${idPrefix}-${type}`}
                className="mt-0.5"
                checked={draft.eventTypes.includes(type)}
                onCheckedChange={() =>
                  onChange({
                    ...draft,
                    eventTypes: toggle(draft.eventTypes, type),
                  })
                }
              />
              <span className="flex flex-col">
                <code className="text-xs">{type}</code>
                <span className="text-xs text-muted-foreground">
                  {EVENT_TYPE_HINTS[type]}
                </span>
              </span>
            </label>
          ))}
        </div>
      )}

      {sections.includes("projects") && (
        <div className="flex flex-col gap-2">
          <Label>Projects</Label>
          <label
            htmlFor={`${idPrefix}-all-projects`}
            className="flex items-start gap-2.5"
          >
            <Checkbox
              id={`${idPrefix}-all-projects`}
              className="mt-0.5"
              checked={draft.projectIds === "all"}
              onCheckedChange={(checked) =>
                onChange({ ...draft, projectIds: checked ? "all" : [] })
              }
            />
            <span className="flex flex-col text-sm">
              All projects
              <span className="text-xs text-muted-foreground">
                Includes projects created later.
              </span>
            </span>
          </label>
          {draft.projectIds !== "all" && (
            <div className="ml-6 flex flex-col gap-2">
              {PROJECTS.map((project) => (
                <label
                  key={project.id}
                  htmlFor={`${idPrefix}-${project.id}`}
                  className="flex items-center gap-2.5 text-sm"
                >
                  <Checkbox
                    id={`${idPrefix}-${project.id}`}
                    checked={draft.projectIds.includes(project.id)}
                    onCheckedChange={() =>
                      onChange({
                        ...draft,
                        projectIds: toggle(
                          draft.projectIds as string[],
                          project.id,
                        ),
                      })
                    }
                  />
                  {project.name}
                </label>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
