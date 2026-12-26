import { prisma } from "@workspace/db";

import { deleteOrganizationFiles } from "./delete-organization-files";
import type { ListSoleMemberOrganizationsOutput } from "./list-sole-member-organizations";

/**
 * Closes the Organization's pending Testimonial request before it is deleted,
 * as its own deletion does. The Testimonial domain owns it, so the caller
 * passes it in.
 */
type ExpireOrganizationTestimonialRequest = (input: {
  organizationId: string;
  now: Date;
}) => Promise<unknown>;

/**
 * Deletes the Organizations a deleted User was the only Member of, as
 * `listSoleMemberOrganizations` read them before the deletion, then frees
 * their stored files. A failure is logged, not thrown: the User is already
 * deleted, and one Organization must not keep the next from going.
 */
export async function deleteMemberlessOrganizations(
  organizations: ListSoleMemberOrganizationsOutput,
  {
    expireTestimonialRequest,
    db = prisma,
  }: {
    expireTestimonialRequest: ExpireOrganizationTestimonialRequest;
    db?: typeof prisma;
  },
) {
  for (const { id, files } of organizations) {
    try {
      await expireTestimonialRequest({ organizationId: id, now: new Date() });

      // deleteMany so the guard and the delete are one statement: an
      // Organization a Member joined since the read is kept, files included.
      const { count } = await db.organization.deleteMany({
        where: { id, members: { none: {} } },
      });
      if (count === 0) continue;

      await deleteOrganizationFiles(files);
    } catch (error) {
      console.error(`Failed to delete memberless organization ${id}:`, error);
    }
  }
}
