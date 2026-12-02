import { McpIcon } from "@workspace/ui/components/icons/mcp-icon";
import {
  Bug,
  Clapperboard,
  Mic,
  SquareDashedMousePointer,
  SquareKanban,
} from "lucide-react";
import type { Route } from "next";
import type { ComponentType } from "react";

type FeatureLink = {
  // Also the card's `id` on /features, so a feature without a page links to its card.
  slug: string;
  title: string;
  // Header menu only: the card and page keep the keyword, the sitewide nav favors clarity.
  navLabel?: string;
  summary: string;
  description: string;
  href: Route;
  linkLabel?: string;
  icon: ComponentType<{ className?: string }>;
  // Hues from the board's assignee palette, kept clear of the status colours.
  iconClassName: string;
  iconTileClassName: string;
};

// Titles and link labels repeat each target page's primary keyword, for SEO.
export const featureLinks: FeatureLink[] = [
  {
    slug: "website-annotation",
    icon: SquareDashedMousePointer,
    iconClassName: "text-violet-700 dark:text-violet-300",
    iconTileClassName: "bg-violet-500/15",
    title: "Website annotation tool",
    summary: "Clients click an element on your site and comment.",
    description:
      "Clients click an element on your site and comment. The report arrives with the selector, a screenshot, the page URL and browser data, and masking keeps sensitive data out of it.",
    href: "/features/website-annotation" as Route,
    linkLabel: "Explore the website annotation tool",
  },
  {
    slug: "website-bug-reporting",
    icon: Bug,
    iconClassName: "text-orange-700 dark:text-orange-300",
    iconTileClassName: "bg-orange-500/15",
    title: "Website bug reporting tool",
    navLabel: "Actionable bug reports",
    summary: "Bug reports with a replay, console and network logs.",
    description:
      "Each bug report carries the console and network history and a replay of the last minute before the reviewer clicked, so a developer can reproduce it without a follow-up question.",
    href: "/features/actionable-bug-reports" as Route,
    linkLabel: "Explore the website bug reporting tool",
  },
  {
    slug: "narrated-recording",
    icon: Mic,
    iconClassName: "text-pink-700 dark:text-pink-300",
    iconTileClassName: "bg-pink-500/15",
    title: "Screen recording bug report",
    navLabel: "Narrated recording",
    summary: "Clients explain a bug out loud while they show it.",
    description:
      "Clients talk through the bug while they navigate your site. The report arrives with a replay of the page, a transcript synced to it, and the console and network logs.",
    href: "/features/narrated-recording" as Route,
    linkLabel: "Explore the screen recording bug report",
  },
  {
    slug: "video-review",
    icon: Clapperboard,
    iconClassName: "text-sky-700 dark:text-sky-300",
    iconTileClassName: "bg-sky-500/15",
    title: "Video review",
    summary: "Clients comment on the exact moment of a video.",
    description:
      "Upload a video and share a link. Clients mark the exact moment or a range and point at the frame, with no account needed.",
    href: "/#video-review" as Route,
    linkLabel: "See video review",
  },
  {
    slug: "kanban-board",
    icon: SquareKanban,
    iconClassName: "text-teal-700 dark:text-teal-300",
    iconTileClassName: "bg-teal-500/15",
    title: "Kanban board",
    summary: "Triage, assign and resolve every piece of feedback.",
    description:
      "Site and video feedback land on the same board, where your team triages, assigns and moves each item from new to resolved.",
    href: "/features#kanban-board" as Route,
  },
  {
    slug: "mcp-server",
    icon: McpIcon,
    iconClassName: "text-indigo-700 dark:text-indigo-300",
    iconTileClassName: "bg-indigo-500/15",
    title: "MCP server",
    summary: "Your coding agent fetches and fixes feedback.",
    description:
      "Your coding agent fetches feedback with its full context, fixes the code and marks the item resolved from the terminal.",
    href: "/integrations/mcp" as Route,
    linkLabel: "Learn about the MCP server for coding agents",
  },
];
