"use client";

import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor,
} from "@workspace/ui/components/combobox";
import { FormControl } from "@workspace/ui/components/form";

type ProjectOption = { id: string; name: string };

type ProjectMultiSelectProps = {
  projects: ProjectOption[];
  selectedIds: string[];
  onChange: (projectIds: string[]) => void;
  disabled?: boolean;
};

/** A searchable list of Projects, the chosen ones shown as removable chips. */
export function ProjectMultiSelect({
  projects,
  selectedIds,
  onChange,
  disabled,
}: ProjectMultiSelectProps) {
  const anchor = useComboboxAnchor();
  const selected = projects.filter(({ id }) => selectedIds.includes(id));

  return (
    <Combobox
      multiple
      items={projects}
      value={selected}
      onValueChange={(next) => onChange(next.map(({ id }) => id))}
      itemToStringLabel={(project) => project.name}
      isItemEqualToValue={(a, b) => a.id === b.id}
      disabled={disabled}
    >
      <ComboboxChips ref={anchor}>
        {selected.map((project) => (
          <ComboboxChip key={project.id} className="max-w-full">
            <span className="truncate">{project.name}</span>
          </ComboboxChip>
        ))}
        <FormControl>
          <ComboboxChipsInput
            aria-label="Selected projects"
            placeholder={selected.length === 0 ? "Select projects" : undefined}
          />
        </FormControl>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No projects found.</ComboboxEmpty>
        <ComboboxList>
          {(project: ProjectOption) => (
            <ComboboxItem key={project.id} value={project}>
              <span className="truncate">{project.name}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
