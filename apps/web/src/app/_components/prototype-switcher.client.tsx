"use client";

// PROTOTYPE: throwaway variant switcher for UI prototypes. Never ships to production.

import { cn } from "@workspace/ui/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";
import * as React from "react";

type PrototypeVariant = { key: string; name: string };

export function usePrototypeVariant(defaultKey: string) {
  return useQueryState("variant", parseAsString.withDefault(defaultKey))[0];
}

type PrototypeSwitcherProps = {
  variants: readonly PrototypeVariant[];
  // Where the bar sits; bottom centre unless the prototype covers it.
  positionClassName?: string;
};

export function PrototypeSwitcher({
  variants,
  positionClassName = "bottom-4 left-1/2 -translate-x-1/2",
}: PrototypeSwitcherProps) {
  const [current, setCurrent] = useQueryState(
    "variant",
    parseAsString.withDefault(variants[0]?.key ?? ""),
  );
  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  );

  const cycle = React.useCallback(
    (step: number) => {
      const next = variants[(index + step + variants.length) % variants.length];
      if (next) void setCurrent(next.key);
    },
    [index, setCurrent, variants],
  );

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        e.defaultPrevented ||
        target?.closest(
          "input, textarea, select, [contenteditable], [role=menu], [role=tablist], [role=grid], [cmdk-root]",
        ) ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      if (e.key === "ArrowLeft") cycle(-1);
      if (e.key === "ArrowRight") cycle(1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [cycle]);

  if (process.env.NODE_ENV === "production") return null;

  const variant = variants[index];

  return (
    <div
      className={cn(
        "fixed z-[100] flex items-center gap-1 rounded-full bg-fuchsia-600 p-1 text-white shadow-xl ring-2 ring-fuchsia-300",
        positionClassName,
      )}
    >
      <button
        type="button"
        onClick={() => cycle(-1)}
        className="rounded-full p-1.5 hover:bg-white/20"
        aria-label="Previous variant"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="px-2 text-xs font-semibold whitespace-nowrap">
        {variant?.key} ({variant?.name}) · {index + 1}/{variants.length}
      </span>
      <button
        type="button"
        onClick={() => cycle(1)}
        className="rounded-full p-1.5 hover:bg-white/20"
        aria-label="Next variant"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
