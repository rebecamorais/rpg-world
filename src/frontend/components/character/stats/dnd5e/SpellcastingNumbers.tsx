'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { Hint } from '@frontend/components/ui/hint';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import { useCharacterActions, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassContents } from '@frontend/hooks/useClassResources';
import { loadedClasses, rollClassIds } from '@frontend/lib/dnd5e/class-contents';

import { rollSheetOf, sheetRules } from '@shared/systems/dnd5e/dice/sheet-roll';
import { type Spellcasting, spellcastingOf } from '@shared/systems/dnd5e/dice/spell-roll';
import { magicSystemOf } from '@shared/systems/dnd5e/magic-system';

// The limits the API accepts (characters.schemas.ts)
const LIMIT = 100;

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);

/**
 * The spell attack and the save DC on the sheet (FICHA-11): computed from the casting ability and
 * the proficiency bonus, by the same `spellcastingOf` the server rolls with. Typing a number makes
 * it manual, and it wins until the person goes back to the automatic one; each is on its own.
 *
 * A sheet the app can't compute for (two classes in the class field, no edition, a class that
 * doesn't cast) still has the numbers by hand, once it tracks magic. Not shown otherwise.
 */
export function SpellcastingNumbers() {
  const t = useTranslations('spellcasting');
  const character = useLoadedCharacter();
  const { update } = useCharacterActions();
  const sheet = useMemo(() => rollSheetOf(character), [character]);
  const { contents, loading, failed } = useClassContents(
    character.edition ?? '2014',
    rollClassIds(sheet),
  );
  const casting = useMemo(
    () => spellcastingOf(sheet, sheetRules(sheet, loadedClasses(contents))),
    [sheet, contents],
  );
  // Removing the last number by hand doesn't make the group vanish under the person's hands
  const [startedWithNumbers] = useState(casting !== null);
  // Until the class arrives the automatic number isn't known, and could only flash in later. If it
  // can't be read, "No number" would be wrong: the server still computes one
  if (loading || failed || (!casting && !startedWithNumbers && !magicSystemOf(character)))
    return null;

  return (
    <div role="group" aria-labelledby="sheet-spellcasting" className="mt-6 flex flex-col gap-2">
      <h2 id="sheet-spellcasting" className="text-label text-muted-foreground">
        {t('title')}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <CastingNumber
          label={t('attack')}
          hint={t('attackHint')}
          number={casting?.attack ?? null}
          bonus
          onChange={(spellAttackBonus) => update({ spellAttackBonus })}
        />
        <CastingNumber
          label={t('dc')}
          hint={t('dcHint')}
          number={casting?.dc ?? null}
          onChange={(spellSaveDc) => update({ spellSaveDc })}
        />
      </div>
    </div>
  );
}

function CastingNumber({
  label,
  hint,
  number,
  bonus = false,
  onChange,
}: {
  label: string;
  hint: string;
  number: Spellcasting['dc'];
  /** Written with its sign, like an attack bonus. */
  bonus?: boolean;
  /** `undefined` goes back to the automatic number. */
  onChange: (value: number | undefined) => void;
}) {
  const t = useTranslations('spellcasting');
  const card = useRef<HTMLDivElement>(null);
  const stateId = useId();
  // Counts the presses on the card's button: each redraws the field, so half-typed text doesn't
  // outlive the number it was replacing
  const [presses, setPresses] = useState(0);
  // "Set by hand" opens an empty field; only a number typed there goes to the sheet
  const [adding, setAdding] = useState(false);
  // The button pressed goes away. The card takes the focus, or the field when it's time to type
  const typing = useRef(false);
  useEffect(() => {
    if (presses === 0) return;
    (typing.current ? card.current?.querySelector('input') : card.current)?.focus();
  }, [presses]);
  const press = (toType: boolean) => {
    typing.current = toType;
    setAdding(toType);
    if (!toType) onChange(undefined);
    setPresses((count) => count + 1);
  };

  const button = (text: string, toType: boolean) => (
    <Button
      variant="ghost"
      size="sm"
      data-sheet-edit
      className="h-auto min-h-8 px-1 whitespace-normal pointer-coarse:min-h-11"
      // Starts with what is on screen, so it can be called by voice
      aria-label={`${text}: ${label}`}
      onClick={() => press(toType)}
    >
      {text}
    </Button>
  );

  return (
    <div
      ref={card}
      tabIndex={-1}
      role="group"
      aria-label={label}
      aria-describedby={stateId}
      className="border-input bg-muted focus-visible:ring-ring flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2 outline-none focus-visible:ring-2"
    >
      <span className="text-muted-foreground flex max-w-full items-center gap-1 text-center text-xs">
        {label}
        <Hint label={label} hint={hint} className="shrink-0">
          <AppIcon name="Info" size={14} aria-hidden="true" />
        </Hint>
      </span>
      {number || adding ? (
        <NumberInput
          key={presses}
          ghost
          aria-label={label}
          aria-describedby={stateId}
          // It can be negative, and the iPhone's numeric keypad has no minus sign
          inputMode={bonus ? 'text' : 'numeric'}
          signed={bonus}
          value={number?.total ?? null}
          // Typing the automatic number makes it manual too: it stops following the sheet
          reportSame={!number?.fixed}
          min={-LIMIT}
          max={LIMIT}
          onValueChange={(value) => {
            onChange(value);
            setAdding(false);
          }}
          onBlur={(e) => {
            // Left empty; switching windows doesn't count as leaving, and a text that isn't a number
            // stays, with what is wrong
            const { value } = e.currentTarget;
            if (!value.trim() && document.activeElement !== e.currentTarget) setAdding(false);
          }}
          showIcon={false}
          className="field-sizing-content h-7 w-auto min-w-[2ch] p-0 text-center font-mono text-xl font-bold focus-visible:px-1 md:text-xl pointer-coarse:h-11 pointer-coarse:min-w-11"
        />
      ) : (
        <span aria-hidden="true" className="font-mono text-xl font-bold">
          —
        </span>
      )}
      <span id={stateId} className="text-caption text-muted-foreground" aria-live="polite">
        {number ? t(number.fixed ? 'manual' : 'automatic') : t('none')}
      </span>
      {!number && !adding && button(t('byHand'), true)}
      {number?.fixed &&
        button(
          number.automatic === null
            ? t('remove')
            : t('follow', { value: bonus ? signed(number.automatic) : String(number.automatic) }),
          false,
        )}
    </div>
  );
}
