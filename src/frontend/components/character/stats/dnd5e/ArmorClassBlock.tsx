'use client';

import { type KeyboardEvent, useId, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Dialog } from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import { StatBlock } from '@frontend/components/ui/stat-block';
import { useCharacterActions, useLoadedCharacter } from '@frontend/context/CharacterContext';

import { ArmorClassDialog } from './ArmorClassDialog';
import { useArmorClass } from './useArmorClass';

/** What the sheet leaves out of an automatic AC because of how it is filled in: fixable there. */
const LEFT_OUT: readonly string[] = [
  'formula-without-edition',
  'several-classes',
  'subclass-unknown',
];

/**
 * The AC on the sheet (FICHA-12): the number in force, "Automatic" or "Manual" under it, and where
 * it comes from one press away. As with the spell numbers, typing a number makes it manual and it
 * wins until the person goes back to the automatic one.
 */
export function ArmorClassBlock({ inputClassName }: { inputClassName: string }) {
  const t = useTranslations('armorClass');
  const tStats = useTranslations('combatStats');
  const { update } = useCharacterActions();
  const { ac: typedAc } = useLoadedCharacter();
  const armorClass = useArmorClass();
  const { automatic, value, calculated, untrained, loading } = armorClass;
  const [open, setOpen] = useState(false);
  // Going back to automatic redraws the field: half-typed text doesn't outlive the number it replaced
  const [resets, setResets] = useState(0);
  const field = useRef<HTMLDivElement>(null);
  // "Set by hand" in the dialog: the focus lands in the field, ready to type
  const toType = useRef(false);
  // The number the sheet had when a digit made it manual in this stretch of typing: emptying the
  // field and leaving gives the sheet back to the automatic AC, as it was
  const wasAutomatic = useRef<{ ac: number } | null>(null);
  const stateId = useId();

  const state = t(automatic ? 'automatic' : 'manual');
  const attention =
    untrained.length > 0 ||
    (automatic &&
      (calculated.known
        ? calculated.notCounted.some(({ code }) => LEFT_OUT.includes(code))
        : !loading));

  return (
    <StatBlock
      icon="shoulder-armor"
      label={tStats('armorClass')}
      hint={tStats('hints.armorClass')}
      footer={
        // Its own height on a touch screen, not `touch-target`: that would cover the field above.
        // Not a <button>: the GM's read-only sheet is a disabled fieldset, and where the number
        // comes from is there to be read (as `Hint`)
        <span
          id={stateId}
          role="button"
          tabIndex={0}
          aria-haspopup="dialog"
          aria-label={t(attention ? 'openWithWarning' : 'open', { state })}
          onClick={() => setOpen(true)}
          onKeyDown={(event: KeyboardEvent) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            setOpen(true);
          }}
          className="focus-ring text-caption text-muted-foreground hover:text-foreground -mt-1 inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md underline decoration-dotted underline-offset-4 pointer-coarse:-mb-2 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center"
        >
          {attention && (
            <AppIcon
              name="TriangleAlert"
              size={14}
              className="text-warning-flare shrink-0"
              aria-hidden="true"
            />
          )}
          {state}
        </span>
      }
    >
      <div ref={field} className="min-w-0">
        <NumberInput
          key={resets}
          ghost
          aria-label={tStats('armorClass')}
          value={value}
          placeholder={loading ? '…' : '—'}
          min={0}
          max={1_000}
          // Typing the automatic number makes it manual too: it stops following the sheet
          reportSame={automatic}
          onValueChange={(ac) => {
            if (automatic) wasAutomatic.current = { ac: typedAc };
            update({ ac, acAutomatic: false });
          }}
          onBlur={(e) => {
            // Switching windows doesn't count as leaving
            if (document.activeElement === e.currentTarget) return;
            // Emptied and left, on a sheet that was automatic when the typing began: it stays
            // automatic, as the spell numbers do. A manual AC that was already there is left alone
            if (!e.currentTarget.value.trim() && (automatic || wasAutomatic.current)) {
              if (wasAutomatic.current) update({ ...wasAutomatic.current, acAutomatic: true });
              setResets((count) => count + 1);
            }
            wasAutomatic.current = null;
          }}
          showIcon={false}
          className={inputClassName}
        />
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <ArmorClassDialog
            armorClass={armorClass}
            onFollow={() => {
              update({ acAutomatic: true });
              setResets((count) => count + 1);
            }}
            onByHand={() => {
              toType.current = true;
              setOpen(false);
            }}
            onCloseAutoFocus={(event) => {
              if (!toType.current) return;
              toType.current = false;
              event.preventDefault();
              field.current?.querySelector('input')?.focus();
            }}
          />
        )}
      </Dialog>
    </StatBlock>
  );
}
