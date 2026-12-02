"use client";

import { LabelledSwitch } from "./labelled-switch.client";

type SelectionFrameSwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
};

export function SelectionFrameSwitch({
  checked,
  onCheckedChange,
  className,
}: SelectionFrameSwitchProps) {
  return (
    <LabelledSwitch
      label="Show selection frame"
      checked={checked}
      onCheckedChange={onCheckedChange}
      className={className}
    />
  );
}
