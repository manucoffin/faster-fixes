import type { WebPage, WithContext } from "schema-dts";
import { JsonLd } from "./json-ld";

type WebPageSchemaProps = {
  title: string;
  description: string;
  url: string;
  datePublished?: string;
  dateModified?: string;
  /** Schema.org @id of the entity the page is about (e.g. SoftwareApplication). */
  aboutId?: string;
};

export function WebPageSchema({
  title,
  description,
  url,
  datePublished,
  dateModified,
  aboutId,
}: WebPageSchemaProps) {
  const jsonLd: WithContext<WebPage> = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    name: title,
    description,
    url,
    inLanguage: "en-US",
    ...(datePublished && { datePublished }),
    ...(dateModified && { dateModified }),
    ...(aboutId && {
      about: { "@id": aboutId },
      mainEntity: { "@id": aboutId },
    }),
    isPartOf: {
      "@id": `${url.split("/").slice(0, 3).join("/")}#website`,
    },
  };

  return <JsonLd data={jsonLd} />;
}
