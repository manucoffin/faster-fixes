import {
  LabelColorEnum,
  type LabelColor,
  pickDefaultLabelColor,
} from "@/app/_domains/feedback/_helpers/feedback-label";
import { CreateLabelSchema } from "@/app/_domains/feedback/_services/create-label.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

const LabelFormSchema = CreateLabelSchema.pick({ name: true }).extend({
  color: LabelColorEnum,
});

type LabelFormInput = z.input<typeof LabelFormSchema>;
type LabelFormOutput = z.output<typeof LabelFormSchema>;

export type LabelFormTarget =
  | {
      kind: "create";
      organizationId: string;
      /** The colours in use, so the form starts on the one the service would pick. */
      usedColors: string[] | undefined;
    }
  | { kind: "edit"; label: { id: string; name: string; color: string } };

function readDefaultValues(target: LabelFormTarget): LabelFormInput {
  if (target.kind === "edit") {
    const color = LabelColorEnum.safeParse(target.label.color);
    return {
      name: target.label.name,
      color: color.success ? color.data : "gray",
    };
  }
  return { name: "", color: pickDefaultLabelColor(target.usedColors ?? []) };
}

/** The create and edit form of a Label, closed by `onDone` once saved. */
export function useLabelForm(target: LabelFormTarget, onDone: () => void) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const form = useForm<LabelFormInput, unknown, LabelFormOutput>({
    resolver: zodResolver(LabelFormSchema),
    defaultValues: readDefaultValues(target),
  });

  const onSaved = async (message: string) => {
    await queryClient.invalidateQueries(
      trpc.authenticated.organization.label.list.queryFilter(),
    );
    toast.success(message);
    onDone();
  };

  // A taken name belongs to the name field; any other refusal, such as the
  // limit of the Organization, to the whole form.
  const onError = (error: {
    message: string;
    data?: { code?: string } | null;
  }) => {
    if (error.data?.code === "CONFLICT") {
      form.setError("name", { message: error.message });
      return;
    }
    form.setError("root", {
      message: error.message || "The label could not be saved.",
    });
  };

  const createLabel = useMutation(
    trpc.authenticated.organization.label.create.mutationOptions({
      onSuccess: () => onSaved("Label created."),
      onError,
    }),
  );

  const updateLabel = useMutation(
    trpc.authenticated.organization.label.update.mutationOptions({
      onSuccess: () => onSaved("Label updated."),
      onError,
    }),
  );

  const onSubmit = form.handleSubmit(
    (values: { name: string; color: LabelColor }) => {
      if (target.kind === "create") {
        createLabel.mutate({
          organizationId: target.organizationId,
          ...values,
        });
      } else {
        updateLabel.mutate({ labelId: target.label.id, ...values });
      }
    },
  );

  return {
    form,
    onSubmit,
    isPending: createLabel.isPending || updateLabel.isPending,
  };
}
