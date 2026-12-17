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
