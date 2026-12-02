import { cn } from "@workspace/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

type FaqDisclosureItem = {
  question: string;
  content: ReactNode;
};

type FaqDisclosureListProps = {
  items: FaqDisclosureItem[];
  className?: string;
  questionClassName?: string;
};

// Native <details> keeps every answer in the server HTML, where search engines
// and AI answers read it; a Radix accordion only mounts the open one.
export function FaqDisclosureList({
  items,
  className,
  questionClassName,
}: FaqDisclosureListProps) {
  return (
    <div className={className}>
      {items.map((item) => (
        <details
          key={item.question}
          name="faq"
          className="group border-b last:border-b-0"
        >
          <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-md py-5 text-left outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <h3 className={cn("font-medium", questionClassName)}>
              {item.question}
            </h3>
            <ChevronDownIcon className="pointer-events-none mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className="pb-5">{item.content}</div>
        </details>
      ))}
    </div>
  );
}
