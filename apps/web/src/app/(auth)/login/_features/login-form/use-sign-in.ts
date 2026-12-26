import { defaultRedirect } from "@/app/_constants/routes";
import type { SignInUserInput } from "@/app/_domains/auth/_services/sign-in-user.schema";
import { signIn } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import {
  readServerSignInError,
  readSignInError,
} from "../../_helpers/read-sign-in-error";

type SignInError = ReturnType<typeof readSignInError>;

class BrowserSignInError extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
  ) {
    super("Sign in refused");
  }
}

/**
 * Signs a User in. Outside a flow, through the server and on to `nextUrl`.
 * In an MCP connection's flow, from the browser through Better Auth's
 * client: its provider plugin attaches the signed query of the page, and the
 * provider answers with the flow's next step, which the client follows.
 */
export function useSignIn({
  resumesMcpConnection,
  onError,
}: {
  resumesMcpConnection: boolean;
  onError: (error: SignInError) => void;
}) {
  const trpc = useTRPC();
  const router = useRouter();
  const nextUrl = useSearchParams().get("nextUrl");

  const serverMutation = useMutation(
    trpc.auth.signInUser.mutationOptions({
      onError: (error) => {
        onError(
          readServerSignInError({
            code: error.data?.code,
            message: error.message,
          }),
        );
      },
      onSuccess: () => {
        router.push(
          (nextUrl === null || nextUrl === ""
            ? defaultRedirect
            : nextUrl) as Route,
        );
      },
    }),
  );

  const browserMutation = useMutation({
    mutationFn: async (input: SignInUserInput) => {
      const { error } = await signIn.email(input);
      if (error) throw new BrowserSignInError(error.code, error.status);
    },
    onError: (error) => {
      onError(
        readSignInError(
          error instanceof BrowserSignInError
            ? { code: error.code, status: error.status }
            : {},
        ),
      );
    },
  });

  const mutation = resumesMcpConnection ? browserMutation : serverMutation;
  return {
    signIn: (input: SignInUserInput) => mutation.mutate(input),
    // The browser path's success is a navigation away from the page: the form
    // stays disabled until it happens.
    isPending:
      mutation.isPending || (resumesMcpConnection && browserMutation.isSuccess),
  };
}
