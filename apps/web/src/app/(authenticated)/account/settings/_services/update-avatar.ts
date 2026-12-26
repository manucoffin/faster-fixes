import { deleteStorageObject } from "@/server/storage/objects";
import { isStorageKeyUnder } from "@/server/storage/storage-key";
import { prisma } from "@workspace/db";

export async function updateAvatar(
  { userId }: { userId: string },
  db: typeof prisma = prisma,
) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { image: true },
  });

  // The User can write any string to `image` through Better Auth, so only an
  // object of their own avatar folder is deleted. An OAuth provider avatar is
  // an absolute URL and falls outside it too.
  if (user.image && isStorageKeyUnder(user.image, `user-avatars/${userId}/`)) {
    try {
      await deleteStorageObject({ key: user.image });
    } catch (error) {
      console.error(
        `Failed to delete old avatar from R2 (key=${user.image}):`,
        error,
      );
    }
  }
}
