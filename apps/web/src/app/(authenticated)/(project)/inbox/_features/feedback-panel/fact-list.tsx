import type { ReactNode } from "react";

type FactListProps = {
  children: ReactNode;
};

export function FactList({ children }: FactListProps) {
  return <dl className="flex w-full min-w-0 flex-col gap-1">{children}</dl>;
}

type FactProps = {
  label: string;
  children: ReactNode;
};

/** One name and its value, aligned with the other rows of its list. */
export function Fact({ label, children }: FactProps) {
  return (
    <div className="grid min-h-6 grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 text-sm">
      <dt className="truncate text-muted-foreground" title={label}>
        {label}
      </dt>
      <dd className="flex min-w-0 items-center gap-1">{children}</dd>
    </div>
  );
}
