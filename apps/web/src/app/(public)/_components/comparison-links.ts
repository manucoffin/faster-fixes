const comparisons = [
  { slug: "bugherd", name: "BugHerd" },
  { slug: "marker-io", name: "Marker.io" },
  { slug: "usersnap", name: "Usersnap" },
  { slug: "userback", name: "Userback" },
  { slug: "atarim", name: "Atarim" },
  { slug: "gleap", name: "Gleap" },
  { slug: "ruttl", name: "Ruttl" },
  { slug: "markup-io", name: "Markup.io" },
] as const;

export type ComparisonSlug = (typeof comparisons)[number]["slug"];

export const comparisonLinks = comparisons.map(({ slug, name }) => ({
  slug,
  text: `${name} alternative`,
  href: `/vs/${slug}` as const,
}));
