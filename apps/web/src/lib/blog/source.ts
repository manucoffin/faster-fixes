import { blog } from "@collections/server";
import { loader, update } from "fumadocs-core/source";

import { isBlogPostShown } from "./is-blog-post-shown";

// Filtered at the source, so a hidden draft is absent from the index, its
// page, its card image and the sitemap alike.
const shownBlog = update(blog.toFumadocsSource())
  .files((files) =>
    files.filter(
      (file) =>
        file.type !== "page" ||
        isBlogPostShown(file.data, process.env.NODE_ENV),
    ),
  )
  .build();

export const blogSource = loader({
  baseUrl: "/blog",
  source: shownBlog,
});
