import { limitCurrentPasswordAttempt } from "@/server/trpc/middlewares/limit-auth-attempt";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { headers } from "next/headers";
import { deleteAccount } from "./settings/_services/delete-account";
import { DeleteAccountSchema } from "./settings/_services/delete-account.schema";
import { getCurrentEmail } from "./settings/_services/get-current-email";
import { getProfile } from "./settings/_services/get-profile";
import { hasPassword } from "./settings/_services/has-password";
import { updateAvatar } from "./settings/_services/update-avatar";
import { updatePassword } from "./settings/_services/update-password";
import { UpdatePasswordSchema } from "./settings/_services/update-password.schema";
import { updateProfile } from "./settings/_services/update-profile";
import { UpdateProfileSchema } from "./settings/_services/update-profile.schema";

export const accountRouter = router({
  delete: protectedProcedure
    .input(DeleteAccountSchema)
    .use(limitCurrentPasswordAttempt)
    .mutation(async ({ ctx, input }) =>
      deleteAccount({
        userId: ctx.session.user.id,
        password: input.password,
        headers: await headers(),
      }),
    ),
  profile: router({
    get: protectedProcedure.query(({ ctx }) =>
      getProfile({ userId: ctx.session.user.id }),
    ),
    update: protectedProcedure
      .input(UpdateProfileSchema)
      .mutation(({ input, ctx }) =>
        updateProfile({
          userId: ctx.session.user.id,
          firstName: input.firstName,
          lastName: input.lastName,
        }),
      ),
    updateAvatar: protectedProcedure.mutation(({ ctx }) =>
      updateAvatar({ userId: ctx.session.user.id }),
    ),
  }),
  email: router({
    get: protectedProcedure.query(({ ctx }) =>
      getCurrentEmail({ userId: ctx.session.user.id }),
    ),
  }),
  password: router({
    isSet: protectedProcedure.query(({ ctx }) =>
      hasPassword({ userId: ctx.session.user.id }),
    ),
    update: protectedProcedure
      .input(UpdatePasswordSchema)
      .use(limitCurrentPasswordAttempt)
      .mutation(async ({ input }) =>
        updatePassword({
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
          headers: await headers(),
        }),
      ),
  }),
});
