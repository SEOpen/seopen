import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * An on/off setting inside a form: a native checkbox drawn as a switch, with its label and what
 * turning it on does. It posts like the checkbox it is, so the form's action reads the same field.
 * On is the text colour, not the accent: a setting being on is a state, not an action.
 */
export function Toggle({
  name,
  label,
  hint,
  defaultChecked,
  disabled,
  value,
  className,
}: {
  name: string;
  label: ReactNode;
  /** What it does when on, in a sentence. */
  hint?: ReactNode;
  defaultChecked?: boolean;
  disabled?: boolean;
  value?: string;
  className?: string;
}) {
  return (
    <label className={cn("flex items-start gap-3 text-sm", disabled && "text-disabled", className)}>
      <input
        type="checkbox"
        role="switch"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="relative mt-0.5 h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--color-control-edge)] transition-colors duration-[120ms] ease-instrument after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-secondary after:transition-[translate,background-color] after:duration-[120ms] after:ease-instrument checked:bg-fg checked:shadow-none checked:after:translate-x-4 checked:after:bg-bg focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
      />
      <span className="min-w-0">
        <span className="font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  );
}
