import { Settings2, SquareKanban, SquarePlay, Users } from "lucide-react";

export const PROJECT_NAVIGATION_ITEMS = [
  { label: "Task board", href: "/inbox", icon: SquareKanban },
  { label: "Reviewers", href: "/reviewers", icon: Users },
  { label: "Videos", href: "/videos", icon: SquarePlay },
  { label: "Project settings", href: "/settings", icon: Settings2 },
] as const;

/** Whether a page shows the active Project, as opposed to the Organization or the User. */
export function isProjectPath(pathname: string): boolean {
  return PROJECT_NAVIGATION_ITEMS.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
