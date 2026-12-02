import { APP_URL } from "@/app/_constants/app";
import { BreadcrumbSchema } from "@/app/_components/seo/breadcrumb-schema";
import { FaqSchema } from "@/app/_components/seo/faq-schema";
import { SoftwareApplicationSchema } from "@/app/(public)/_components/seo/software-application-schema";
import { WebPageSchema } from "@/app/_components/seo/web-page-schema";
import { TestimonialsSection } from "@/app/_domains/testimonial/testimonials-section/testimonials-section";
import { buildSocialMetadata } from "@/app/(public)/_helpers/build-social-metadata";
import type { Metadata } from "next";
import { NarratedRecordingCta } from "./_features/narrated-recording-cta";
import {
  NarratedRecordingFaq,
  narratedRecordingFaqs,
} from "./_features/narrated-recording-faq";
import { NarratedRecordingHero } from "./_features/narrated-recording-hero";
import { NarratedRecordingHowItWorks } from "./_features/narrated-recording-how-it-works";
import { NarratedRecordingIntro } from "./_features/narrated-recording-intro";
import { NarratedRecordingReconstruction } from "./_features/narrated-recording-reconstruction";
import { NarratedRecordingTranscript } from "./_features/narrated-recording-transcript";

const pageUrl = `${APP_URL}/features/narrated-recording`;
// Without the site name suffix: with it, the title overflows the search result width.
const title = "Screen recording bug report: voice, replay and console logs";
const description =
  "The client narrates the bug on your site. You get the replay, the transcript and the console logs, ready for Claude Code or Cursor. Free plan.";
const datePublished = "2026-12-02T00:00:00.000Z";
const dateModified = "2026-12-02T00:00:00.000Z";

export const metadata: Metadata = {
  title: {
    absolute: title,
  },
  description,
  keywords: [
    "screen recording bug report",
    "video bug report",
    "bug report with screen recording",
    "record bug report with voice",
    "narrated bug report",
    "bug report transcript",
    "loom alternative for bug reports",
  ],
  alternates: {
    canonical: pageUrl,
  },
  ...buildSocialMetadata({
    path: "/features/narrated-recording",
    title,
    description,
  }),
};

export default function Page() {
  return (
    <div>
      <NarratedRecordingHero />
      <NarratedRecordingIntro />
      <NarratedRecordingHowItWorks />
      <NarratedRecordingReconstruction />
      <NarratedRecordingTranscript />
      <TestimonialsSection />
      <NarratedRecordingFaq />
      <NarratedRecordingCta />

      <SoftwareApplicationSchema />
      <WebPageSchema
        title={title}
        description={description}
        url={pageUrl}
        datePublished={datePublished}
        dateModified={dateModified}
        aboutId={`${APP_URL}#software`}
      />
      <BreadcrumbSchema
        items={[
          { name: "Home", url: APP_URL },
          { name: "Features", url: `${APP_URL}/features` },
          { name: "Narrated recording", url: pageUrl },
        ]}
      />
      <FaqSchema faqs={narratedRecordingFaqs} />
    </div>
  );
}
