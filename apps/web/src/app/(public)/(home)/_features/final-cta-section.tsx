import { InstallCta } from "../../_components/install-cta";

export function FinalCtaSection() {
  return (
    <InstallCta className="py-16 md:py-24" signupLabel="Get Started Free">
      <h2 className="text-3xl font-bold md:text-4xl">
        Add the widget to your site in two minutes.
      </h2>
      <p className="mt-4 max-w-xl text-lg text-muted-foreground md:text-xl">
        Install it with one package or one script tag, then send your client the
        link. The Free plan has no time limit.
      </p>
    </InstallCta>
  );
}
