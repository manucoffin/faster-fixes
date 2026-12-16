import {
  LABEL_NAME_MAX_LENGTH,
  LABELS_PER_FEEDBACK,
  LABELS_PER_ORGANIZATION,
  normalizeLabelName,
  toLabelNameKey,
} from "@/app/_domains/feedback/_helpers/feedback-label";

type PickerLabel = { id: string; name: string };

/**
 * What the Label list of a Feedback offers for what the Member typed: the
 * Labels whose name contains it, whatever the case, and the name to create
 * when no Label has it. At 10 Labels on the Feedback the others are closed,
 * and at 100 in the Organization nothing more can be created.
 */
export function readLabelPicker<T extends PickerLabel>({
  labels,
  selectedIds,
  search,
}: {
  labels: readonly T[];
  selectedIds: readonly string[];
  search: string;
}) {
  const name = normalizeLabelName(search);
  const key = name.toLowerCase();
  const atFeedbackLimit = new Set(selectedIds).size >= LABELS_PER_FEEDBACK;
  const atOrganizationLimit = labels.length >= LABELS_PER_ORGANIZATION;
  const nameIsFree =
    name.length > 0 &&
    name.length <= LABEL_NAME_MAX_LENGTH &&
    !labels.some((label) => toLabelNameKey(label.name) === key);

  return {
    matches: labels.filter((label) => toLabelNameKey(label.name).includes(key)),
    // The created Label is put on the Feedback, so a full Feedback creates none.
    createName:
      nameIsFree && !atOrganizationLimit && !atFeedbackLimit ? name : null,
    atFeedbackLimit,
    atOrganizationLimit,
    isDisabled: (labelId: string) =>
      atFeedbackLimit && !selectedIds.includes(labelId),
  };
}
