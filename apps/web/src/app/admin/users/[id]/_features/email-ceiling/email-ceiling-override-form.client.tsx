"use client";

import {
  EmailCeilingOverrideFormSchema,
  type EmailCeilingOverrideFormValues,
} from "@/app/admin/users/_services/update-organization-email-ceiling.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

type EmailCeilingOverrideFormProps = {
  organizationId: string;
  override: number | null;
};

export function EmailCeilingOverrideForm({
  organizationId,
  override,
}: EmailCeilingOverrideFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const form = useForm<EmailCeilingOverrideFormValues>({
    resolver: zodResolver(EmailCeilingOverrideFormSchema),
    values: { override: override === null ? "" : String(override) },
  });

  const updateMutation = useMutation(
    trpc.admin.users.emailCeiling.update.mutationOptions({
      onSuccess: (_, { override: saved }) => {
        toast.success(saved === null ? "Override cleared." : "Override saved.");
        return queryClient.invalidateQueries(
          trpc.admin.users.emailCeiling.list.queryFilter(),
        );
      },
      onError: (error) => {
        toast.error(error.message || "The override could not be saved.");
      },
    }),
  );

  const onSubmit = form.handleSubmit(({ override: value }) =>
    updateMutation.mutate({
      organizationId,
      override: value === "" ? null : Number(value),
    }),
  );

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex items-start gap-2">
        <FormField
          control={form.control}
          name="override"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormControl>
                <Input
                  {...field}
                  inputMode="numeric"
                  placeholder="Plan's level"
                  aria-label="Email ceiling override"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={updateMutation.isPending}
        >
          Save
        </Button>
      </form>
    </Form>
  );
}
