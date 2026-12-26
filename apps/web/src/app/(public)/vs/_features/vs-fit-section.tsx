import type { Route } from "next";
import Link from "next/link";
import { SectionBody } from "../../features/_components/section-body";
import { VsFitList } from "./vs-fit-list";
import { VsSection } from "./vs-section";

type VsFitSectionProps = {
  competitorName: string;
  intro: string;
  competitorPoints: string[];
  fasterFixesPoints: string[];
  alternativesHref: Route;
  // What the alternatives page does, ending the sentence that links to it.
  alternativesPage: string;
};

export function VsFitSection({
  competitorName,
  intro,
  competitorPoints,
  fasterFixesPoints,
  alternativesHref,
  alternativesPage,
}: VsFitSectionProps) {
  const columns = [
    { name: competitorName, points: competitorPoints },
    { name: "FasterFixes", points: fasterFixesPoints },
  ];

  return (
    <VsSection
      eyebrow="Fit"
      title={`${competitorName} or FasterFixes: which one to pick`}
      intro={intro}
    >
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16">
        {columns.map(({ name, points }) => (
          <div key={name}>
            <h3 className="text-xl font-medium tracking-tight">
              {`Pick ${name} if`}
            </h3>
            <VsFitList points={points} className="mt-6" />
          </div>
        ))}
      </div>
      <SectionBody className="mt-12 max-w-2xl">
        <p>
          If neither fits, our{" "}
          <Link
            href={alternativesHref}
          >{`${competitorName} alternatives`}</Link>
          {` page ${alternativesPage}`}
        </p>
      </SectionBody>
    </VsSection>
  );
}
