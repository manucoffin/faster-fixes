import type { ReactNode } from "react";

type PropertyProps = {
  label: string;
  children: ReactNode;
};

/** A labelled value of the detail Sheet, in either of its side columns. */
export function Property({ label, children }: PropertyProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground uppercase">
        {label}
      </h4>
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        {children}
      </div>
    </div>
  );
}
