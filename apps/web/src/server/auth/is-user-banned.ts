/** Whether the User is banned at `now`: a ban past its end no longer holds. */
export function isUserBanned(
  user: { banned: unknown; banExpires: unknown },
  now: Date,
) {
  if (user.banned !== true) return false;
  return !(user.banExpires instanceof Date && user.banExpires <= now);
}
