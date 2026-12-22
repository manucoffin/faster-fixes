import type { z } from "zod";

import type {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";

export type CommentVisibility = z.infer<typeof CommentVisibilityEnum>;

export type CommentAuthorKind = z.infer<typeof CommentAuthorKindEnum>;
