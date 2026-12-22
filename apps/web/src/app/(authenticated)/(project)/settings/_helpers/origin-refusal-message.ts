import {
  EXTRA_ORIGINS_CEILING,
  type OriginRefusal,
} from "@/app/_domains/project";

/** The sentence shown under an Extra origin or an Open origin the Project domain refused. */
export function originRefusalMessage(refusal: OriginRefusal): string {
  switch (refusal.reason) {
    case "invalid_host":
      return "Enter a host such as staging-agency.com, or a pattern with one * such as mysite-*.vercel.app.";
    case "wildcard_too_broad":
      return "This pattern is too broad. Keep part of the site name next to the *, as in mysite-*.vercel.app.";
    case "covered_by_domain":
      return "The domain already covers this origin.";
    case "too_big":
      return `A project has at most ${EXTRA_ORIGINS_CEILING} extra origins.`;
    case "outside_allowed_origins":
      return "Not an allowed origin. Add it to the domain or the extra origins first.";
  }
}

/**
 * The sentence shown under a new domain that the stored Extra origins or Open
 * origins refuse: those lists are edited in their own forms.
 */
export function domainRefusalMessage(refusals: OriginRefusal[]): string {
  return refusals
    .map((refusal) =>
      refusal.field === "extraOrigins"
        ? `This domain conflicts with the extra origin ${refusal.entry}. Remove it from the extra origins first.`
        : `This domain does not cover the open origin ${refusal.entry}. Remove it from the open origins first.`,
    )
    .join(" ");
}
