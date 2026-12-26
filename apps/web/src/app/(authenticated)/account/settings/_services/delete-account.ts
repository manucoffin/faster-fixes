import { deleteTestimonialPhotos } from "@/app/_domains/testimonial/_services/delete-testimonial-photos";
import { listTestimonialPhotoKeys } from "@/app/_domains/testimonial/_services/list-testimonial-photo-keys";
import { auth } from "@/server/auth";
import {
  BadRequestError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { APIError } from "better-auth/api";
import { hasPassword } from "./has-password";

export async function deleteAccount({
  userId,
  password,
  headers,
}: {
  userId: string;
  password?: string;
  headers: Headers;
}) {
  // Without a password Better Auth settles for a recent session, which is only
  // enough for a User who has none to give.
  if (password === undefined && (await hasPassword({ userId }))) {
    throw new BadRequestError("Password is required to confirm deletion");
  }

  const photoKeys = await listTestimonialPhotoKeys({ userId });

  try {
    await auth.api.deleteUser({
      body: {
        password,
      },
      headers,
    });

    await deleteTestimonialPhotos({ keys: photoKeys });

    return { success: true };
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "SESSION_EXPIRED") {
      throw new PreconditionFailedError(
        "Your last sign-in is more than a day old. Sign out, sign in again, then delete your account.",
      );
    }

    if (error instanceof Error) {
      // Better Auth reports a rejected password through the message, not a
      // code, and it keeps winning over the OAuth branch below: a message
      // naming both tells the User which of the two to act on.
      if (
        error.message.includes("Invalid") ||
        error.message.includes("incorrect") ||
        error.message.includes("password")
      ) {
        throw new BadRequestError("Password is incorrect.");
      }

      if (
        error.message.includes("OAuth") ||
        error.message.includes("provider")
      ) {
        throw new BadRequestError(
          "Please contact support to delete your account.",
        );
      }
    }

    throw error;
  }
}
