import type { z } from "zod";

import type { LegacyFeedbackStatusEnum } from "../_helpers/legacy-feedback-status";

export type LegacyFeedbackStatus = z.infer<typeof LegacyFeedbackStatusEnum>;
