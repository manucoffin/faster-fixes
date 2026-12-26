import { updateDeletedUserNameCopies } from "@/app/_domains/feedback/_services/update-deleted-user-name-copies";
import { deleteMemberlessOrganizations } from "@/app/_domains/organization/_services/delete-memberless-organizations";
import { listSoleMemberOrganizations } from "@/app/_domains/organization/_services/list-sole-member-organizations";
import { deleteTestimonialPhotos } from "@/app/_domains/testimonial/_services/delete-testimonial-photos";
import { expireOrganizationTestimonialRequest } from "@/app/_domains/testimonial/_services/expire-organization-testimonial-request";
import { listTestimonialPhotoKeys } from "@/app/_domains/testimonial/_services/list-testimonial-photo-keys";
import { NotFoundError } from "@/server/errors/domain-errors";
import { prisma } from "@workspace/db";

export async function deleteUser(
  { userId }: { userId: string },
  db: typeof prisma = prisma,
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  const photoKeys = await listTestimonialPhotoKeys({ userId }, db);
  const organizations = await listSoleMemberOrganizations({ userId }, db);

  // A direct delete skips the Better Auth hooks, so the name copies are
  // rewritten here, in the same transaction.
  const deletedUser = await db.$transaction(async (tx) => {
    await updateDeletedUserNameCopies({ userId }, tx);
    return tx.user.delete({
      where: { id: userId },
      select: { id: true, email: true },
    });
  });

  await deleteTestimonialPhotos({ keys: photoKeys });

  // The Organizations the User was the only Member of go with them, as they
  // do when the User deletes their own account.
  await deleteMemberlessOrganizations(organizations, {
    expireTestimonialRequest: (input) =>
      expireOrganizationTestimonialRequest(input, db),
    db,
  });

  return { success: true, user: deletedUser };
}
