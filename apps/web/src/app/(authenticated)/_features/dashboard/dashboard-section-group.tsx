import type { ReactNode } from "react";

type DashboardSectionGroupProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** A heading over several `DashboardSection`s of the same kind. */
export function DashboardSectionGroup({
  title,
  description,
  children,
}: DashboardSectionGroupProps) {
  return (
    <section className="flex flex-col gap-8">
      <div className="border-b pb-4">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>

      <div className="flex flex-col gap-12">{children}</div>
    </section>
  );
}
