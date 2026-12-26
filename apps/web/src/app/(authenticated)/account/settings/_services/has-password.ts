import { prisma } from "@workspace/db";

/** A User who only ever signed in with GitHub has none. */
export async function hasPassword(
  { userId }: { userId: string },
  db: Pick<typeof prisma, "account"> = prisma,
) {
  const account = await db.account.findFirst({
    where: { userId, providerId: "credential", password: { not: null } },
    select: { id: true },
  });

  return account !== null;
}

export type HasPasswordOutput = Awaited<ReturnType<typeof hasPassword>>;
