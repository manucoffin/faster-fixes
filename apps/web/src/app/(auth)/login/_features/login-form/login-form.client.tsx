"use client";

import { forgotPasswordUrl } from "@/app/_constants/routes";
import { SendVerificationEmailButton } from "@/app/_domains/auth/send-verification-email-button/send-verification-email-button.client";
import type { SignInUserInput } from "@/app/_domains/auth/_services/sign-in-user.schema";
import { SignInUserSchema } from "@/app/_domains/auth/_services/sign-in-user.schema";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { PasswordInput } from "@workspace/ui/components/password-input";
import { AlertCircleIcon, MailIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useSignIn } from "./use-sign-in";

type LoginFormProps = {
  /** The URL carries an MCP connection's signed query, to resume after. */
  resumesMcpConnection: boolean;
};

export function LoginForm({ resumesMcpConnection }: LoginFormProps) {
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);

  const form = useForm<SignInUserInput>({
    resolver: zodResolver(SignInUserSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const { signIn, isPending } = useSignIn({
    resumesMcpConnection,
    onError: (error) => {
      if (error.kind === "unverified-email") {
        setUnverifiedEmail(form.getValues("email"));
        return;
      }
      form.setError("root", { message: error.message });
    },
  });

  const onSubmit = async (data: { email: string; password: string }) => {
    setUnverifiedEmail(null);
    signIn(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {/* Email Not Verified */}
        {unverifiedEmail && (
          <Alert>
            <MailIcon />
            <AlertTitle>Email not verified</AlertTitle>
            <AlertDescription>
              <p>Please verify your email address before signing in.</p>
              <SendVerificationEmailButton
                email={unverifiedEmail}
                size="sm"
                className="mt-2"
              >
                Resend verification email
              </SendVerificationEmailButton>
            </AlertDescription>
          </Alert>
        )}

        {/* Server Error */}
        {form.formState.errors.root && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>
              <p>{form.formState.errors.root.message}</p>
            </AlertDescription>
          </Alert>
        )}

        {/* Email Field */}
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="john@example.com"
                  {...field}
                  disabled={isPending}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Password Field */}
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>Password</FormLabel>
                <Link
                  href={forgotPasswordUrl}
                  className="text-xs text-primary hover:underline"
                >
                  Forgot?
                </Link>
              </div>
              <FormControl>
                <PasswordInput
                  placeholder="••••••••"
                  {...field}
                  disabled={isPending}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Submit Button */}
        <Button type="submit" className="w-full" disabled={isPending} size="lg">
          {isPending ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </Form>
  );
}
