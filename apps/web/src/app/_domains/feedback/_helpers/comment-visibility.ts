import { z } from "zod";

// "internal" is an Internal note, read by the Organization alone; "reviewer"
// is a Reply, also read by the Feedback's Reviewer. The DB column is a
// free-form String, so this Zod enum is the only runtime validator.
export const CommentVisibilityEnum = z.enum(["internal", "reviewer"]);

export const COMMENT_BODY_MAX_LENGTH = 10_000;
