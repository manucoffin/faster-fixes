import type { ReactNode } from "react";

type NumberedStepsProps = {
  steps: { title: string; body: ReactNode }[];
};

export function NumberedSteps({ steps }: NumberedStepsProps) {
  return (
    <ol className="flex flex-col gap-6">
      {steps.map((step, index) => (
        <li key={step.title} className="flex gap-4">
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full border font-mono text-sm text-foreground"
          >
            {index + 1}
          </span>
          <p>
            <span className="text-foreground">{step.title}</span> {step.body}
          </p>
        </li>
      ))}
    </ol>
  );
}
