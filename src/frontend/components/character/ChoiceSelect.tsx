'use client';

import { useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { FieldLabel } from '@frontend/components/ui/field';
import { GhostInput } from '@frontend/components/ui/ghost-input';
import { AppIcon } from '@frontend/components/ui/icon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@frontend/components/ui/select';
import { cn } from '@frontend/lib/utils';

// Can't clash with an id: ids have no underscores
const OTHER = '__other__';
const LOADING = '__loading__';
/** How long an opened list waits for the rest of its options before offering what it has. */
const MAX_WAIT_MS = 3000;

export interface ChoiceOption {
  value: string;
  label: string;
  /** Game icon name (game-icons.net). */
  icon?: string;
}

/**
 * A sheet field picked from the system's list (saved as its id), or the player's own, typed after
 * "Other…": class, race, background, alignment. `matched` is the listed option the saved text
 * stands for, if any (an id, or free text from before the list, like "Mago").
 *
 * Opened while `loading`, the list says so instead of passing a few options off as all of them;
 * when the rest arrives, focus goes to the first one, as on any opening. Each load gets one wait of
 * `MAX_WAIT_MS`, counted from its first opening, however often the list is closed and opened again:
 * "Other…" needs no catalog, so once that time has passed, every opening of the same load shows
 * what there is at once. Options once on screen are never taken back for a later load.
 */
export function ChoiceSelect({
  id,
  label,
  value,
  matched,
  options,
  loading = false,
  placeholder,
  otherLabel,
  otherPlaceholder,
  maxLength,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  matched: string | null;
  options: ChoiceOption[];
  /** Part of `options` was asked for and hasn't answered yet. */
  loading?: boolean;
  placeholder: string;
  otherLabel: string;
  otherPlaceholder: string;
  maxLength: number;
  onChange: (value: string) => void;
}) {
  // "Other…" stays picked while its field is still empty
  const [choseOther, setChoseOther] = useState(false);
  const isOther = choseOther || (value !== '' && !matched);
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState(false);
  // When this load's one wait ends, counted from its first opening: closing the list and opening it
  // again doesn't start the wait over, so a hanging catalog costs `MAX_WAIT_MS` at most in all
  const [waitEndsAt, setWaitEndsAt] = useState<number | null>(null);
  if (waiting && !loading) setWaiting(false);
  if (waitEndsAt !== null && !loading) setWaitEndsAt(null);
  useEffect(() => {
    if (!waiting || waitEndsAt === null) return;
    const timer = setTimeout(() => setWaiting(false), Math.max(0, waitEndsAt - Date.now()));
    return () => clearTimeout(timer);
  }, [waiting, waitEndsAt]);
  const input = useRef<HTMLInputElement>(null);
  // Set on picking "Other…": when the list closes, focus goes to the name field, not back to it
  const focusOwnName = useRef(false);

  return (
    <div className="flex flex-col gap-1">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          // With a choice already made, its option stays: the field shows the option's own text
          if (!next || !loading || isOther || matched) {
            setWaiting(false);
            return;
          }
          const now = Date.now();
          const endsAt = waitEndsAt ?? now + MAX_WAIT_MS;
          setWaitEndsAt(endsAt);
          setWaiting(now < endsAt);
        }}
        value={isOther ? OTHER : (matched ?? '')}
        onValueChange={(next) => {
          if (next === OTHER) {
            setChoseOther(true);
            // A listed name is no one's own: start the field empty
            if (matched) onChange('');
            focusOwnName.current = true;
          } else {
            setChoseOther(false);
            onChange(next);
          }
        }}
      >
        <SelectTrigger
          id={id}
          className="bg-muted border-input hover:border-character-muted hover:bg-muted h-10 px-3 font-medium"
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent
          // The room the options will take, kept while they load: measured with one short line, the
          // list settled in any sliver under the field, and stayed there when all of them arrived
          className={cn(
            waiting && 'min-h-[min(20rem,var(--radix-select-content-available-height,20rem))]',
          )}
          onCloseAutoFocus={(event) => {
            if (!focusOwnName.current) return;
            focusOwnName.current = false;
            event.preventDefault();
            input.current?.focus();
          }}
        >
          {waiting ? (
            // Disabled so it can't be picked; not dimmed, since it is a message to read
            <SelectItem
              value={LOADING}
              disabled
              className="text-muted-foreground data-[disabled]:opacity-100"
            >
              {tCommon('loading')}
            </SelectItem>
          ) : (
            <>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  <span className="flex items-center gap-2">
                    {option.icon && (
                      <AppIcon
                        name={option.icon}
                        variant="game"
                        size={16}
                        className="text-character-flare shrink-0"
                      />
                    )}
                    {option.label}
                  </span>
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value={OTHER}>
                <span className="flex items-center gap-2">
                  <AppIcon name="Pencil" size={16} className="text-muted-foreground shrink-0" />
                  {otherLabel}
                </span>
              </SelectItem>
            </>
          )}
        </SelectContent>
      </Select>
      {isOther && (
        <GhostInput
          ref={input}
          aria-label={otherPlaceholder}
          value={value}
          maxLength={maxLength}
          placeholder={otherPlaceholder}
          onChange={(event) => onChange(event.target.value)}
          className="bg-muted border-input hover:border-character-muted focus-visible:bg-background h-10 border border-solid px-3 font-medium"
        />
      )}
    </div>
  );
}
