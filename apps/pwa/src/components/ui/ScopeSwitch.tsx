"use client";

interface ScopeSwitchProps {
  scope: "personal" | "family";
  onChange: (scope: "personal" | "family") => void;
}

export function ScopeSwitch({ scope, onChange }: ScopeSwitchProps) {
  return (
    <div className="scope-switch">
      <span>Save new items to</span>
      <button type="button" className={scope === "personal" ? "selected" : ""} onClick={() => onChange("personal")}>Personal</button>
      <button type="button" className={scope === "family" ? "selected" : ""} onClick={() => onChange("family")}>Family</button>
    </div>
  );
}
