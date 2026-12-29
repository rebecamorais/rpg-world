'use client';

import { Input } from '@frontend/components/ui/input';

/** A number field saved when it loses focus; empty means "none" where `nullable`. */
export function NumberCell({
  label,
  value,
  min,
  max,
  nullable = false,
  placeholder,
  onCommit,
}: {
  label: string;
  value: number | null;
  min: number;
  max: number;
  nullable?: boolean;
  placeholder?: string;
  onCommit: (value: number | null) => void;
}) {
  return (
    <Input
      // A new value from the server (another device, a clamp) resets the field
      key={value ?? ''}
      type="number"
      inputMode="numeric"
      aria-label={label}
      min={min}
      max={max}
      defaultValue={value ?? ''}
      placeholder={placeholder}
      // Enter saves too: blurring runs the same commit as tapping elsewhere
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const field = event.currentTarget;
        const text = field.value.trim();
        const typed = text === '' ? null : Math.round(Number(text));
        // "1e" reads as empty, and only `badInput` tells it from a field cleared on purpose
        const refused =
          field.validity.badInput || Number.isNaN(typed) || (typed === null && !nullable);
        // Leaving it as it was saves nothing, also when what is saved is over the maximum of now
        const kept = refused || typed === value;
        const next = kept ? value : typed === null ? null : Math.min(max, Math.max(min, typed));
        // The field stands for what is saved: "25" over a maximum of 20 must not stay on screen
        field.value = next === null ? '' : String(next);
        if (next !== value) onCommit(next);
      }}
      // 44px tall where it's tapped, like the buttons' touch area
      className="h-9 w-16 px-2 text-center font-mono tabular-nums pointer-coarse:h-11"
    />
  );
}
