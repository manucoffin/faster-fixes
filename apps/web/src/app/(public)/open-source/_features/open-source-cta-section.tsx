import { VsActions } from "../../vs/_features/vs-actions";

export function OpenSourceCtaSection() {
  return (
    <section className="w-full bg-muted/50 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <h2 className="text-3xl font-bold md:text-4xl">
            Ship client fixes without the overhead
          </h2>
          <p className="mt-4 text-lg text-muted-foreground md:text-xl">
            Use the hosted version or self-host. Same product, same source.
          </p>

          <VsActions
            signupLabel="Start free"
            githubLabel="View on GitHub"
            className="mt-8"
          />
        </div>
      </div>
    </section>
  );
}
