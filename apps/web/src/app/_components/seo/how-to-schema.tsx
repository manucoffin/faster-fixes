import type { HowTo, WithContext } from "schema-dts";
import { JsonLd } from "./json-ld";

type HowToStepInput = {
  name: string;
  text: string;
  url?: string;
};

export type HowToSchemaProps = {
  name: string;
  description?: string;
  steps: HowToStepInput[];
};

export function HowToSchema({ name, description, steps }: HowToSchemaProps) {
  const jsonLd: WithContext<HowTo> = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name,
    ...(description && { description }),
    step: steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
      ...(step.url && { url: step.url }),
    })),
  };

  return <JsonLd data={jsonLd} />;
}
