import { z } from "zod";

// Only the name of a token changes after creation: other rights mean a new
// token (ADR-0038).
export const UpdateAgentTokenSchema = z.object({
  organizationId: z.string(),
  tokenId: z.string(),
  name: z.string().trim().min(1, "Name is required.").max(100),
});

export type UpdateAgentTokenInput = z.infer<typeof UpdateAgentTokenSchema>;
