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
 * when the rest arrives, focus goes to the first one, as on any opening. It waits `MAX_WAIT_MS` at
 * most, once per load: "Other…" needs no catalog, so after the wait runs out, later openings of
 * the same load show what there is at once. Options once on screen are never taken back for a
 * later load.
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
  // The wait ran out on this load: a hanging catalog doesn't cost another wait on every opening
  const [gaveUp, setGaveUp] = useState(false);
  if (waiting && !loading) setWaiting(false);
  if (gaveUp && !loading) setGaveUp(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting(false);
      setGaveUp(true);
    }, MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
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
          setWaiting(next && loading && !gaveUp && !isOther && !matched);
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
