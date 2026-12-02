export function NarratedRecordingIntro() {
  return (
    <section className="w-full border-y py-20 md:py-28">
      <div className="container mx-auto px-4">
        <p className="max-w-4xl text-2xl leading-snug font-normal tracking-tight text-pretty text-muted-foreground md:text-3xl md:leading-snug">
          <span className="text-foreground">
            A screen recording bug report usually means a video file.
          </span>{" "}
          A Loom link pasted into a ticket, an MP4 in Slack, from a client who
          explains well out loud and poorly in writing. Someone still has to
          watch it and turn it into steps.{" "}
          <span className="text-foreground">
            With Faster Fixes, the client talks through the bug on your site.
            The report arrives with a replay of the page, a transcript of what
            they said, and the console and network logs.
          </span>
        </p>
      </div>
    </section>
  );
}
