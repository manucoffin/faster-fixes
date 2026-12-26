"use client";

import type { DeleteAccountInput } from "@/app/(authenticated)/account/settings/_services/delete-account.schema";
import { DeleteAccountSchema } from "@/app/(authenticated)/account/settings/_services/delete-account.schema";
import { signOut } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  AlertDialogCancel,
  AlertDialogFooter,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { PasswordInput } from "@workspace/ui/components/password-input";
import { AlertCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

type AccountDeletionFormProps = {
  /** False for a User who signs in with GitHub and never set a password. */
  asksPassword: boolean;
  onDeleted: () => void;
};

export function AccountDeletionForm({
  asksPassword,
  onDeleted,
}: AccountDeletionFormProps) {
  const trpc = useTRPC();
  const router = useRouter();

  const form = useForm<DeleteAccountInput>({
    resolver: zodResolver(DeleteAccountSchema),
    defaultValues: asksPassword ? { password: "" } : {},
  });

  const deleteAccountMutation = useMutation(
    trpc.authenticated.account.delete.mutationOptions({
      onSuccess: async () => {
        toast.success("Your account has been deleted successfully");
        onDeleted();

        await signOut({
          fetchOptions: {
            onSuccess: () => {
              router.push("/");
            },
          },
        });
      },
      onError: (error) => {
        const message = error.message || "An error occurred.";
        form.setError("root", { message });
      },
    }),
  );

  const onSubmit = async (data: DeleteAccountInput) => {
    deleteAccountMutation.mutate(data);
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-4"
      >
        {form.formState.errors.root && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>
              <p>{form.formState.errors.root.message}</p>
            </AlertDescription>
          </Alert>
        )}

        {asksPassword && (
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Confirm by entering your password</FormLabel>
                <FormControl>
                  <PasswordInput
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    disabled={deleteAccountMutation.isPending}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteAccountMutation.isPending}>
            Cancel
          </AlertDialogCancel>
          <Button
            type="submit"
            variant="destructive"
            disabled={deleteAccountMutation.isPending}
          >
            {deleteAccountMutation.isPending
              ? "Deleting..."
              : "Confirm deletion"}
          </Button>
        </AlertDialogFooter>
      </form>
    </Form>
  );
}
