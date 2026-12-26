import type { FAQPage, WithContext } from "schema-dts";
import { JsonLd } from "./json-ld";

export type FaqItem = {
  question: string;
  answer: string;
};

type FaqSchemaProps = {
  faqs: FaqItem[];
};

export function FaqSchema({ faqs }: FaqSchemaProps) {
  const jsonLd: WithContext<FAQPage> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return <JsonLd data={jsonLd} />;
}
