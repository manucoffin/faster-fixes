-- A Reviewer sets their own address: the address awaiting confirmation, when
-- its confirmation was last requested, and when the live address was confirmed
-- by the Reviewer. Empty for every existing Reviewer, with no backfill.

-- AlterTable
ALTER TABLE "reviewer" ADD COLUMN     "emailConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "pendingEmail" TEXT,
ADD COLUMN     "pendingEmailRequestedAt" TIMESTAMP(3);
