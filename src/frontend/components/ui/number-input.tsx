'use client';

import * as React from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import { GhostInput } from '@frontend/components/ui/ghost-input';
import { Input } from '@frontend/components/ui/input';
import { useReportFieldValidity } from '@frontend/context/FieldValidityContext';
import { EARLY_TYPING_ATTRIBUTE } from '@frontend/lib/early-typing';
import { cn } from '@frontend/lib/utils';

type NumberError = 'notANumber' | 'integer' | 'range' | 'min' | 'max';

interface NumberInputProps extends Omit<
  React.ComponentProps<typeof Input>,
  'value' | 'onChange' | 'type' | 'min' | 'max'
> {
  /** `null`: no number yet. The field is empty, and leaving it so is fine. */
  value: number | null;
  /** Called with every valid number typed; invalid text never reaches it. */
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Accepts decimals ("7.5" or "7,5"); whole numbers only otherwise. */
  decimal?: boolean;
  /**
   * Shows the number with the reader's thousands separator ("6,500", "6.500") while the field
   * isn't focused; typing is always the plain number. For fields that pass four digits, like XP.
   */
  grouped?: boolean;
  /** Shows "+2" for a bonus while the field isn't focused; typing is always the plain number. */
  signed?: boolean;
  /**
   * Calls `onValueChange` also when the number typed is the one already there: for a field that
   * shows a computed number, where typing it is how the person makes it theirs.
   */
  reportSame?: boolean;
  /** Renders a GhostInput (inline sheet field) instead of a boxed Input. */
  ghost?: boolean;
  /** For GhostInput: whether to show its pencil icon. */
  showIcon?: boolean;
  /** Told whether the text is a valid number, so a dialog can hold its Save button. */
  onValidityChange?: (valid: boolean) => void;
  containerClassName?: string;
}

const NUMBER = /^-?\d+([.,]\d+)?$/;
/** A bonus is written "+3". Anywhere else "+5" may mean "add 5", and must not become the value. */
const SIGNED_NUMBER = /^[+-]?\d+([.,]\d+)?$/;

/** The number in `text`, or why it isn't one this field accepts. */
function parse(
  text: string,
  { min, max, decimal, signed }: Pick<NumberInputProps, 'min' | 'max' | 'decimal' | 'signed'>,
): { value: number; error?: undefined } | { value?: undefined; error: NumberError } {
  const trimmed = text.trim();
  if (!(signed ? SIGNED_NUMBER : NUMBER).test(trimmed)) return { error: 'notANumber' };

  const value = Number(trimmed.replace(',', '.'));
  if (!decimal && !Number.isInteger(value)) return { error: 'integer' };

  const below = min !== undefined && value < min;
  const above = max !== undefined && value > max;
  if (below || above) {
    return { error: min !== undefined && max !== undefined ? 'range' : below ? 'min' : 'max' };
  }
  return { value };
}

/**
 * Number field that lets the text be anything while typing: clearing it doesn't snap back to 0
 * (or to a default), and out-of-range values aren't clamped. Valid numbers go to
 * `onValueChange` right away; an invalid text keeps the last valid value and shows why once
 * the field loses focus.
 */
function NumberInput({
  value,
  onValueChange,
  min,
  max,
  decimal = false,
  grouped = false,
  signed = false,
  reportSame = false,
  ghost = false,
  showIcon,
  onValidityChange,
  containerClassName,
  className,
  onFocus,
  onBlur,
  onPointerDown,
  onPointerCancel,
  'aria-describedby': describedBy,
  ...props
}: NumberInputProps) {
  const t = useTranslations('common.numberField');
  const format = useFormatter();
  const [focused, setFocused] = React.useState(false);
  const messageId = React.useId();
  const fieldRef = React.useRef<HTMLDivElement>(null);
  const keepCursor = React.useRef(false);
  // Reaching a field with the keyboard selects its text, so typing replaces it. Going from "+6" to
  // "6" rewrites the text and loses that selection ("9" would make 69): select it again. A tap or a
  // click keeps the cursor where it landed, and so does coming back to the window.
  React.useLayoutEffect(() => {
    if (!focused) return;
    if (!keepCursor.current) fieldRef.current?.querySelector('input')?.select();
    keepCursor.current = false;
  }, [focused]);
  // `text` is what the user typed; `base` is the value it stood for. While `value` still
  // equals `base` the text stays; a change from outside (a +/- button, a refetch) replaces it.
  const [edit, setEdit] = React.useState<{ text: string; base: number | null } | null>(null);
  const [showError, setShowError] = React.useState(false);

  const editing = edit !== null && edit.base === value;
  // A number that loads into the empty field the person is already in (the automatic AC waits for
  // the equipped items): selected, or typing "15" beside a late "10" would make "1015"
  const wasEmpty = React.useRef(value === null);
  React.useLayoutEffect(() => {
    const arrived = wasEmpty.current && value !== null && !editing;
    wasEmpty.current = value === null;
    const input = fieldRef.current?.querySelector('input');
    if (arrived && input === document.activeElement) input?.select();
  }, [value, editing]);
  const text = editing ? edit.text : value === null ? '' : String(value);
  // At rest, as the reader writes numbers: "6,500", "10,5" in Portuguese, "+2" for a bonus
  const shown =
    value !== null && (grouped || signed || decimal) && !focused && !editing
      ? format.number(value, {
          useGrouping: grouped,
          maximumFractionDigits: 20,
          signDisplay: signed ? 'always' : 'auto',
        })
      : text;
  const result = parse(text, { min, max, decimal, signed });
  const invalid = editing && result.error !== undefined && !(value === null && text.trim() === '');
  const error = invalid && showError ? result.error : undefined;
  // The form's save waits while the text isn't valid, even before the error shows
  useReportFieldValidity(invalid);

  const Field = ghost ? GhostInput : Input;
  const ghostProps = ghost ? { showIcon } : {};

  return (
    <div ref={fieldRef} className={cn('relative', containerClassName)}>
      <Field
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={shown}
        aria-invalid={error ? true : undefined}
        aria-describedby={cn(error && messageId, describedBy) || undefined}
        onPointerDown={(e) => {
          keepCursor.current = document.activeElement !== e.currentTarget;
          onPointerDown?.(e);
        }}
        onPointerCancel={(e) => {
          // The touch became a scroll: no focus comes from it
          keepCursor.current = false;
          onPointerCancel?.(e);
        }}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onChange={(e) => {
          const next = parse(e.target.value, { min, max, decimal, signed });
          setEdit({ text: e.target.value, base: next.value ?? value });
          onValidityChange?.(next.value !== undefined);
          if (next.value !== undefined && (reportSame || next.value !== value)) {
            onValueChange(next.value);
          }
        }}
        onBlur={(e) => {
          setFocused(false);
          // Still the active element: the window lost the focus, not the field
          const { selectionStart, selectionEnd, value: typed } = e.currentTarget;
          // With all of it selected there is no cursor to keep, and the sign coming and going would
          // turn the selection into one
          const allSelected = selectionStart === 0 && selectionEnd === typed.length;
          keepCursor.current = document.activeElement === e.currentTarget && !allSelected;
          if (result.value !== undefined) {
            setEdit(null);
            setShowError(false);
          } else {
            setShowError(invalid);
          }
          onBlur?.(e);
        }}
        className={cn(
          className,
          // After `className`, so it wins over the field's own border (GhostInput has none)
          error && 'text-danger-flare border-danger rounded-md border border-solid',
          error && ghost && 'px-1',
        )}
        // A grouped number is served as "1,000": an early backspace leaves "1,00", which reads
        // as 1. Better to lose that edit than to save another number.
        {...(grouped && { [EARLY_TYPING_ATTRIBUTE]: undefined })}
        {...ghostProps}
        {...props}
      />
      {error && (
        <p
          id={messageId}
          className="text-danger-flare absolute top-full left-0 z-10 mt-0.5 font-sans text-xs font-medium whitespace-nowrap normal-case"
        >
          {t(error, { min: min ?? 0, max: max ?? 0 })}
        </p>
      )}
    </div>
  );
}

export { NumberInput };
