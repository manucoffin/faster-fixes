import type { z } from "zod";

import type { CommentVisibilityEnum } from "../_helpers/comment-visibility";

export type CommentVisibility = z.infer<typeof CommentVisibilityEnum>;
