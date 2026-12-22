"use client";

import { cn } from "@workspace/ui/lib/utils";
import { BookOpen, SquareTerminal } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

const API_REFERENCE_ROOT = "/docs/api-reference";

export function DocsHeaderNav() {
  const pathname = usePathname();
  const isApiReference =
    pathname === API_REFERENCE_ROOT ||
    pathname.startsWith(`${API_REFERENCE_ROOT}/`);

  const links = [
    {
      href: "/docs" as Route,
      label: "Documentation",
      icon: BookOpen,
      isActive: !isApiReference,
    },
    {
      href: `${API_REFERENCE_ROOT}/overview` as Route,
      label: "API reference",
      icon: SquareTerminal,
      isActive: isApiReference,
    },
  ];

  return (
    <nav
      aria-label="Documentation sections"
      className="flex h-full gap-4 sm:gap-7"
    >
      {links.map(({ href, label, icon: Icon, isActive }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive ? "true" : undefined}
          className={cn(
            // -mb-px: the active underline covers the header's own border.
            "-mb-px flex items-center gap-2 border-b-2 border-transparent text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            isActive && "border-primary text-foreground",
          )}
        >
          <Icon aria-hidden="true" className="hidden size-3.5 sm:block" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
