import z from "zod";

export const EndMcpConnectionSchema = z.object({
  organizationId: z.string(),
  connectionId: z.string(),
});

export type EndMcpConnectionInput = z.infer<typeof EndMcpConnectionSchema>;
