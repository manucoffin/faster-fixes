import { SectionBody } from "../../features/_components/section-body";

export type VsStep = {
  label: string;
  body: string;
};

type VsStepsProps = {
  steps: VsStep[];
};

export function VsSteps({ steps }: VsStepsProps) {
  return (
    <ol className="grid grid-cols-1 md:grid-cols-2 md:gap-x-16">
      {steps.map((step, index) => (
        <li key={step.label} className="flex gap-4 border-t py-6 md:py-8">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-background font-mono text-xs text-foreground">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className="pt-0.5">
            <h3 className="text-lg font-medium">{step.label}</h3>
            <SectionBody className="mt-2 text-base">
              <p>{step.body}</p>
            </SectionBody>
          </div>
        </li>
      ))}
    </ol>
  );
}
