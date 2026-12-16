import { z } from "zod";

import { FeedbackStatusEnum } from "@/app/_domains/feedback";

/** A Status as a tool takes it: `closed` is read as `archived`, as in 0.x. */
export const mcpStatusInput = z
  .enum([...FeedbackStatusEnum.options, "closed"])
  .transform((status) => (status === "closed" ? "archived" : status));

/**
 * A Status filter: one Status, as 0.x sent it, or several. Read as a list
 * either way.
 */
export const mcpStatusFilterInput = z
  .union([mcpStatusInput, z.array(mcpStatusInput).min(1)])
  .transform((value) => [...new Set(Array.isArray(value) ? value : [value])])
  .describe(
    "One Status or several: `new`, `in_progress`, `resolved`, `archived`. `closed` is read as `archived`.",
  );
