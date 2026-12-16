import type { ReactNode } from "react";

type SideBySideProps = {
  children: ReactNode;
};

/**
 * Two columns in the docs, such as a v1 request beside its v2 equivalent.
 * Stacked below `md`, where two code blocks would be too narrow to read.
 */
export function SideBySide({ children }: SideBySideProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 [&>*]:min-w-0">
      {children}
    </div>
  );
}

type SideProps = {
  title: string;
  children: ReactNode;
};

export function Side({ title, children }: SideProps) {
  return (
    <div>
      <p className="mt-0 mb-2 text-sm font-medium text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}
