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

/**
 * The docs: the MDX pages (`page.type === "docs"`), and one virtual page per
 * v2 operation generated from the versioned OpenAPI copy, grouped by tag under
 * the API reference (`page.type === "openapi"`).
 */
export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    openapi: await openapi.staticSource({
      baseDir: "api-reference/(endpoints)/v2",
      groupBy: "tag",
      meta: true,
      name: referencePageName,
    }),
  },
  {
    baseUrl: "/docs",
    plugins: [openapi.loaderPlugin()],
  },
);
