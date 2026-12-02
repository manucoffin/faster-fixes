import type { Route } from "next";
import Link from "next/link";
import { SectionBody } from "../../_components/section-body";
import { SectionHeading } from "../../_components/section-heading";
import { TypedNeverCapturedAnimation } from "../../_components/typed-never-captured-animation";
import { ReconstructionVsVideoAnimation } from "../_components/illustrations/reconstruction-vs-video-animation";

export function NarratedRecordingReconstruction() {
  return (
    <section className="w-full bg-muted/50 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <SectionHeading>
          A reconstruction of the page, not a video of the screen
        </SectionHeading>

        <div className="mt-12 grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <SectionBody>
            <p>
              <span className="text-foreground">
                A bug report with a screen recording captures pixels. A narrated
                Recording captures the page itself:
              </span>{" "}
              its content as it changed, and the clicks, scrolling and pointer
              movements, on every page of your site the client visits while
              recording. It plays back sharp at any size, and shows nothing
              outside the page.
            </p>
            <p>
              The console and network history covers the whole Recording: from
              just before the client pressed record, through every page load,
              until they sent it. A screen recording shows an error only if the
              developer tools happened to be open. This report carries the error
              itself.
            </p>
          </SectionBody>

          <ReconstructionVsVideoAnimation />
        </div>

        <div className="mt-20 grid grid-cols-1 items-center gap-12 md:mt-24 lg:grid-cols-2 lg:gap-16">
          <div>
            <h3 className="text-xl font-medium tracking-tight">
              What stays out of the Recording
            </h3>
            <SectionBody className="mt-4">
              <p>
                What the client types in a form field is never recorded, nor the
                widget itself, canvas, video or third-party iframes. Mark any
                element with <code>data-ff-mask</code> to hide its text, or{" "}
                <code>data-ff-block</code> to leave it out entirely, as the{" "}
                <Link
                  href={
                    "/docs/widget/recording#masking-and-blocking-content" as Route
                  }
                >
                  recording docs
                </Link>{" "}
                show.
              </p>
              <p>
                Masking applies to the page, not to the voice: whatever the
                client says is recorded and transcribed as spoken.
              </p>
            </SectionBody>
          </div>

          <div className="lg:order-first">
            <TypedNeverCapturedAnimation />
          </div>
        </div>
      </div>
    </section>
  );
}
