import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { type FaqItem, FaqSchema } from "@/app/_components/seo/faq-schema";
import { HowToSchema } from "@/app/_components/seo/how-to-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { APP_URL } from "@/app/_constants/app";
import { SoftwareApplicationSchema } from "../../_components/seo/software-application-schema";
import type { VsStep } from "./vs-steps";

type VsPageSchemasProps = {
  competitorName: string;
  breadcrumbLabel?: string;
  title: string;
  description: string;
  url: string;
  datePublished: string;
  dateModified: string;
  // Omitted when the page has no migration section.
  migrationSteps?: VsStep[];
  migrationDescription?: string;
  faqs: FaqItem[];
};

// The structured data every /vs/ page ends with.
export function VsPageSchemas({
  competitorName,
  breadcrumbLabel = `${competitorName} alternative`,
  title,
  description,
  url,
  datePublished,
  dateModified,
  migrationSteps,
  migrationDescription = `Migrate client feedback from ${competitorName} to FasterFixes in four steps.`,
  faqs,
}: VsPageSchemasProps) {
  return (
    <>
      <SoftwareApplicationSchema />
      <WebPageSchema
        title={title}
        description={description}
        url={url}
        datePublished={datePublished}
        dateModified={dateModified}
        aboutId={`${APP_URL}#software`}
      />
      <BreadcrumbSchema
        items={[
          { name: "Home", url: APP_URL },
          { name: breadcrumbLabel, url },
        ]}
      />
      {migrationSteps && (
        <HowToSchema
          name={`How to switch from ${competitorName} to FasterFixes`}
          description={migrationDescription}
          steps={migrationSteps.map((step) => ({
            name: step.label,
            text: step.body,
          }))}
        />
      )}
      <FaqSchema faqs={faqs} />
    </>
  );
}
