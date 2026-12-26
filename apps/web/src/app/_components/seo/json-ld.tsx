import type { Thing, WithContext } from "schema-dts";

type JsonLdProps = {
  data: WithContext<Thing>;
};

export function JsonLd({ data }: JsonLdProps) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        // Keeps a "</script>" inside a value from closing the tag.
        __html: JSON.stringify(data).replaceAll("<", "\\u003c"),
      }}
    />
  );
}
