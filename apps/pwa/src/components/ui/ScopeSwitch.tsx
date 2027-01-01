"use client";

import { Segmented } from "@/components/ui/Segmented";

interface ScopeSwitchProps {
  scope: "personal" | "family";
  onChange: (scope: "personal" | "family") => void;
}

export function ScopeSwitch({ scope, onChange }: ScopeSwitchProps) {
  return (
    <Segmented
      label="Save to"
      value={scope}
      onChange={onChange}
      options={[{ id: "personal", label: "Personal" }, { id: "family", label: "Family" }]}
    />
  );
}
