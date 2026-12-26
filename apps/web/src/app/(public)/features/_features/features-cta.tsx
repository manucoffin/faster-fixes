import type { ComponentProps, ReactNode } from "react";
import { InstallCta } from "../../_components/install-cta";
import { SectionBody } from "../_components/section-body";
import { SectionHeading } from "../_components/section-heading";

type FeaturesCtaProps = {
  title: string;
  children?: ReactNode;
  signupLabel?: string;
  link?: ComponentProps<typeof InstallCta>["link"];
};

export function FeaturesCta({
  title,
  children = "Install the widget with one package or one script tag, then send your client a review link. The Free plan includes the full capture and has no time limit.",
  signupLabel = "Start on the Free plan",
  link,
}: FeaturesCtaProps) {
  return (
    <InstallCta
      className="py-20 md:py-28"
      signupLabel={signupLabel}
      link={link}
    >
      <SectionHeading className="md:text-5xl">{title}</SectionHeading>
      <SectionBody className="mt-6 max-w-xl">
        <p>{children}</p>
      </SectionBody>
    </InstallCta>
  );
}
