import { docs } from "@collections/server";
import { loader } from "fumadocs-core/source";
import type {
  OperationOutput,
  PagesBuilder,
  WebhookOutput,
} from "fumadocs-openapi";

import { openapi } from "./openapi";

/**
 * The file name of a reference page: its `operationId` in kebab case, so
 * `listFeedbacks` is served at `.../list-feedbacks` like every other docs URL.
 * The audit of the OpenAPI document guarantees every operation has one.
 */
function referencePageName(
  this: PagesBuilder,
  output: Omit<OperationOutput, "path"> | Omit<WebhookOutput, "path">,
) {
  const operationId =
    output.type === "operation"
      ? this.fromExtractedOperation(output.item)?.operation.operationId
      : undefined;
  if (!operationId) {
    throw new Error(`An operation of ${output.schemaId} has no operationId.`);
  }
  return operationId.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

const ENDPOINTS_DIR = "api-reference/(endpoints)/v2";

const endpoints = await openapi.staticSource({
  baseDir: ENDPOINTS_DIR,
  groupBy: "tag",
  meta: true,
  name: referencePageName,
});

// The generated `meta.json` of a tag folder lists its operations only, so the
// hand-written page of the object, `index.mdx`, would be left out of the group.
const endpointFiles = endpoints.files.map(
  (file): (typeof endpoints.files)[number] =>
    file.type === "meta" && file.path !== `${ENDPOINTS_DIR}/meta.json`
      ? {
          ...file,
          data: { ...file.data, pages: ["index", ...(file.data.pages ?? [])] },
        }
      : file,
);

/**
 * The docs: the MDX pages (`page.type === "docs"`), and one virtual page per
 * v2 operation generated from the versioned OpenAPI copy, grouped by tag under
 * the API reference (`page.type === "openapi"`).
 */
export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    openapi: { ...endpoints, files: endpointFiles },
  },
  {
    baseUrl: "/docs",
    plugins: [openapi.loaderPlugin()],
  },
);
