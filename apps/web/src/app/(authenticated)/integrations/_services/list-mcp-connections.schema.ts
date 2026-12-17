import z from "zod";

export const ListMcpConnectionsSchema = z.object({
  organizationId: z.string(),
});

export type ListMcpConnectionsInput = z.infer<typeof ListMcpConnectionsSchema>;
