import { z } from "zod";

// What brought a Reviewer, as stored on it. The DB column is a free-form
// String, so this Zod enum is the only runtime validator.
export const ReviewerCreatedViaEnum = z.enum([
  "member",
  "api",
  "open_origin",
  "video",
  "import",
]);

// The Reviewers a person or a script brought to the website: the dashboard's
// list holds these, never the import Reviewer nor the Reviewers of a Video.
export const ListedReviewerCreatedViaEnum = ReviewerCreatedViaEnum.extract([
  "member",
  "api",
  "open_origin",
]);
