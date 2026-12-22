import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import { formatDistanceToNow } from "date-fns";
import { ChevronRight } from "lucide-react";
import {
  describeActivityEntry,
  describeActivityRun,
} from "../_helpers/activity-entry-line";
import type { ConversationActivityEntry } from "../_helpers/conversation-timeline";

type ActivityRunProps = {
  entries: ConversationActivityEntry[];
};

// Consecutive entries fold into one line that opens on a click, so a burst of
// changes does not drown the conversation.
export function ActivityRun({ entries }: ActivityRunProps) {
  const [only] = entries;
  if (entries.length === 1 && only) return <ActivityLine entry={only} />;

  return (
    <Collapsible className="flex flex-col gap-1.5">
      <CollapsibleTrigger className="group mx-auto flex items-center gap-1 rounded-sm px-1 text-center text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <ChevronRight className="size-3 shrink-0 transition-transform group-data-[state=open]:rotate-90" />
        {describeActivityRun(entries)}
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1.5">
        {entries.map((entry) => (
          <ActivityLine key={entry.id} entry={entry} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

type ActivityLineProps = {
  entry: ConversationActivityEntry;
};

function ActivityLine({ entry }: ActivityLineProps) {
  return (
    <p className="text-center text-xs text-muted-foreground">
      {describeActivityEntry(entry)}
      <span aria-hidden> · </span>
      <time
        dateTime={entry.createdAt.toISOString()}
        title={entry.createdAt.toLocaleString()}
      >
        {formatDistanceToNow(entry.createdAt, { addSuffix: true })}
      </time>
    </p>
  );
}
