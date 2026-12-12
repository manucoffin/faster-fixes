"use client";

// PROTOTYPE, throwaway: the triage controls of a Feedback (Status, assignee,
// Priority, Labels, due date), stubbed on the in-memory store. Each takes an
// `appearance` so a variant can show it as a rail field or as a chip.

import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import { Button } from "@workspace/ui/components/button";
import { Calendar } from "@workspace/ui/components/calendar";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { cn } from "@workspace/ui/lib/utils";
import { format, parseISO } from "date-fns";
import {
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Minus,
  Plus,
  SignalHigh,
  SignalLow,
  SignalMedium,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import * as React from "react";
import { LABEL_COLORS, type ProtoPriority } from "./prototype-store";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type PrototypeFeedback,
} from "./use-prototype-feedback";

type Appearance = "field" | "chip";

function triggerClassName(appearance: Appearance) {
  return appearance === "field"
    ? "flex h-9 w-full items-center gap-2 rounded-md border bg-background px-3 text-left text-sm hover:bg-accent"
    : "inline-flex h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs font-medium hover:bg-accent";
}

type ControlProps = {
  data: PrototypeFeedback;
  appearance?: Appearance;
};

type StatusControlProps = {
  data: PrototypeFeedback;
};

export function StatusControl({ data }: StatusControlProps) {
  const appearance = getFeedbackStatusAppearance(data.proto.status);
  const StatusIcon = appearance.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium hover:opacity-80",
            appearance.pillClassName,
          )}
        >
          <StatusIcon className="size-3.5" />
          {STATUS_LABELS[data.proto.status] ?? data.proto.status}
          <ChevronDown className="size-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={data.proto.status}
          onValueChange={data.setStatus}
        >
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AssigneeControl({ data, appearance = "field" }: ControlProps) {
  const assignee = data.members.find((m) => m.id === data.proto.assigneeId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={triggerClassName(appearance)}>
          <UserRound className="size-3.5 shrink-0 text-muted-foreground" />
          <span
            className={cn("truncate", !assignee && "text-muted-foreground")}
          >
            {assignee?.name ?? "Unassigned"}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={data.proto.assigneeId ?? "none"}
          onValueChange={(v) => data.setAssignee(v === "none" ? null : v)}
        >
          <DropdownMenuRadioItem value="none">Unassigned</DropdownMenuRadioItem>
          {data.members.map((member) => (
            <DropdownMenuRadioItem key={member.id} value={member.id}>
              {member.name ?? "Unknown"}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PRIORITY_ICONS: Record<ProtoPriority, LucideIcon> = {
  urgent: CircleAlert,
  high: SignalHigh,
  medium: SignalMedium,
  low: SignalLow,
};

type PriorityIconProps = {
  priority: ProtoPriority | null;
};

function PriorityIcon({ priority }: PriorityIconProps) {
  const Icon = priority ? PRIORITY_ICONS[priority] : Minus;
  return (
    <Icon
      className={cn(
        "size-3.5 shrink-0",
        priority === "urgent" ? "text-orange-500" : "text-muted-foreground",
      )}
    />
  );
}

export function PriorityControl({ data, appearance = "field" }: ControlProps) {
  const { priority } = data.proto;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={triggerClassName(appearance)}>
          <PriorityIcon priority={priority} />
          <span className={cn(!priority && "text-muted-foreground")}>
            {priority ? PRIORITY_LABELS[priority] : "No priority"}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={priority ?? "none"}
          onValueChange={(v) =>
            data.setPriority(v === "none" ? null : (v as ProtoPriority))
          }
        >
          <DropdownMenuRadioItem value="none">
            <PriorityIcon priority={null} />
            No priority
          </DropdownMenuRadioItem>
          {(Object.keys(PRIORITY_LABELS) as ProtoPriority[]).map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <PriorityIcon priority={value} />
              {PRIORITY_LABELS[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DueDateControl({ data, appearance = "field" }: ControlProps) {
  const { dueDate, status } = data.proto;
  const today = format(new Date(), "yyyy-MM-dd");
  // Overdue only while the Feedback is neither resolved nor Archived.
  const isOverdue =
    dueDate !== null &&
    dueDate < today &&
    status !== "resolved" &&
    status !== "closed";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            triggerClassName(appearance),
            isOverdue && "border-destructive/40 text-destructive",
          )}
        >
          <CalendarDays
            className={cn(
              "size-3.5 shrink-0",
              !isOverdue && "text-muted-foreground",
            )}
          />
          <span className={cn(!dueDate && "text-muted-foreground")}>
            {dueDate ? format(parseISO(dueDate), "MMM d, yyyy") : "No due date"}
          </span>
          {isOverdue && <span className="text-xs font-medium">Overdue</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={dueDate ? parseISO(dueDate) : undefined}
          onSelect={(date) =>
            data.setDueDate(date ? format(date, "yyyy-MM-dd") : null)
          }
        />
        {dueDate && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => data.setDueDate(null)}
            >
              Remove due date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

type LabelChipProps = {
  name: string;
  color: string;
};

function LabelChip({ name, color }: LabelChipProps) {
  return (
    <span className="inline-flex h-6 max-w-full items-center gap-1.5 rounded-full border bg-background px-2 text-xs">
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: LABEL_COLORS[color] }}
      />
      <span className="truncate">{name}</span>
    </span>
  );
}

const MAX_LABELS_PER_FEEDBACK = 10;

export function LabelsControl({ data }: StatusControlProps) {
  const [search, setSearch] = React.useState("");
  const selected = data.labels.filter((l) =>
    data.proto.labelIds.includes(l.id),
  );
  const isFull = selected.length >= MAX_LABELS_PER_FEEDBACK;
  const trimmed = search.trim();
  const canCreate =
    trimmed.length > 0 &&
    !data.labels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase());

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {selected.map((label) => (
        <LabelChip key={label.id} name={label.name} color={label.color} />
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed px-2 text-xs text-muted-foreground hover:bg-accent"
          >
            <Plus className="size-3" />
            Label
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-0">
          <Command>
            <CommandInput
              placeholder="Find or create a label"
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty>No label found.</CommandEmpty>
              <CommandGroup>
                {data.labels.map((label) => {
                  const isSelected = data.proto.labelIds.includes(label.id);
                  return (
                    <CommandItem
                      key={label.id}
                      value={label.name}
                      disabled={isFull && !isSelected}
                      onSelect={() => data.toggleLabel(label.id)}
                    >
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: LABEL_COLORS[label.color] }}
                      />
                      <span className="truncate">{label.name}</span>
                      {isSelected && <Check className="ml-auto size-3.5" />}
                    </CommandItem>
                  );
                })}
                {canCreate && !isFull && (
                  <CommandItem
                    value={`create ${trimmed}`}
                    onSelect={() => {
                      data.createAndAddLabel(trimmed);
                      setSearch("");
                    }}
                  >
                    <Plus className="size-3.5" />
                    Create “{trimmed}”
                  </CommandItem>
                )}
              </CommandGroup>
            </CommandList>
          </Command>
          {isFull && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              A Feedback holds up to 10 labels.
            </p>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
