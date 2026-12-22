"use client";

import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import { useActiveProject } from "@/app/_domains/project/active-project/active-project-provider.client";
import { cn } from "@workspace/ui/lib/utils";
import { formatDistanceToNowStrict } from "date-fns";
import { Reply } from "lucide-react";
import Link from "next/link";
import type { ListProjectSummariesOutput } from "../_services/list-project-summaries";

type StatusCountProps = {
  status: "new" | "in_progress" | "resolved";
  count: number;
  label: string;
};

function StatusCount({ status, count, label }: StatusCountProps) {
  const { icon: StatusIcon, pillClassName } =
    getFeedbackStatusAppearance(status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums",
        // A colour on a zero would draw the eye to nothing.
        count > 0 ? pillClassName : "text-muted-foreground",
      )}
    >
      <StatusIcon className="size-3" aria-hidden />
      {count} {label}
    </span>
  );
}

type ProjectCardProps = {
  project: ListProjectSummariesOutput[number];
};

export function ProjectCard({ project }: ProjectCardProps) {
  const { setActiveProject } = useActiveProject();

  return (
    <Link
      href="/inbox"
      onClick={() => setActiveProject(project.id)}
      className="flex h-full flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground transition-colors outline-none hover:border-foreground/25 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start gap-3">
        <div
          className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted text-sm font-medium uppercase"
          aria-hidden
        >
          {Array.from(project.name.trim())[0]}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{project.name}</p>
          <p className="truncate text-sm text-muted-foreground">
            {project.domain}
          </p>
        </div>
        {project.awaitingReplyCount > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-violet-500/12 px-1.5 py-0.5 text-xs font-medium text-violet-700 tabular-nums dark:text-violet-300">
            <Reply className="size-3" aria-hidden />
            {project.awaitingReplyCount} awaiting reply
          </span>
        )}
      </div>

      {project.lastFeedbackAt ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            <StatusCount status="new" count={project.newCount} label="new" />
            <StatusCount
              status="in_progress"
              count={project.inProgressCount}
              label="in progress"
            />
            <StatusCount
              status="resolved"
              count={project.resolvedCount}
              label="resolved"
            />
          </div>

          <p className="mt-auto text-xs text-muted-foreground">
            Last feedback{" "}
            {formatDistanceToNowStrict(project.lastFeedbackAt, {
              addSuffix: true,
            })}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No feedback yet.</p>
      )}
    </Link>
  );
}
