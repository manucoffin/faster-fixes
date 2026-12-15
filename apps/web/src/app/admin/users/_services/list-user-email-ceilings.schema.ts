import { z } from "zod";

export const ListUserEmailCeilingsSchema = z.object({
  userId: z.string().min(1),
});

export type ListUserEmailCeilingsInput = z.infer<
  typeof ListUserEmailCeilingsSchema
>;
