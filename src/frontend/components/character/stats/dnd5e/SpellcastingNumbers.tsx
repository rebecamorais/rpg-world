'use client';

import { useMemo, useRef } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { Hint } from '@frontend/components/ui/hint';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import { useCharacterActions, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useClassResources } from '@frontend/hooks/useClassResources';

import { rollSheetOf, sheetRules } from '@shared/systems/dnd5e/dice/sheet-roll';
import { type Spellcasting, spellcastingOf } from '@shared/systems/dnd5e/dice/spell-roll';

// The limits the API accepts (characters.schemas.ts)
const LIMIT = 100;

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);

/**
 * The spell attack and the save DC on the sheet (FICHA-11): computed from the casting ability and
 * the proficiency bonus, by the same `spellcastingOf` the server rolls with. Typing a number makes
 * it manual, and it wins until the person goes back to the automatic one; each is on its own. Not
 * shown on a sheet that doesn't cast.
 */
export function SpellcastingNumbers() {
  const t = useTranslations('spellcasting');
  const character = useLoadedCharacter();
  const { update } = useCharacterActions();
  const sheet = useMemo(() => rollSheetOf(character), [character]);
  const { content, loading } = useClassResources(character.edition ?? '2014', sheet.classId);
  const casting = useMemo(
    () => spellcastingOf(sheet, sheetRules(sheet, { resources: () => content })),
    [sheet, content],
  );
  // Until the class arrives the automatic number isn't known, and could only flash in later
  if (loading || !casting) return null;

  return (
    <div role="group" aria-labelledby="sheet-spellcasting" className="mt-6 flex flex-col gap-2">
      <h3 id="sheet-spellcasting" className="text-label text-muted-foreground">
        {t('title')}
      </h3>
      <div className="grid grid-cols-2 gap-3">
        <CastingNumber
          label={t('attack')}
          hint={t('attackHint')}
          number={casting.attack}
          bonus
          onChange={(spellAttackBonus) => update({ spellAttackBonus })}
        />
        <CastingNumber
          label={t('dc')}
          hint={t('dcHint')}
          number={casting.dc}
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
  const field = useRef<HTMLDivElement>(null);
  if (!number) return null;
  const { total, fixed, automatic } = number;

  return (
    <div
      ref={field}
      className="border-input bg-muted flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2"
    >
      <span className="text-muted-foreground flex max-w-full items-center gap-1 text-center text-xs">
        {label}
        <Hint label={label} hint={hint} className="shrink-0">
          <AppIcon name="Info" size={14} aria-hidden="true" />
        </Hint>
      </span>
      <NumberInput
        ghost
        aria-label={label}
        // It can be negative, and the iPhone's numeric keypad has no minus sign
        inputMode={bonus ? 'text' : 'numeric'}
        signed={bonus}
        value={total}
        min={-LIMIT}
        max={LIMIT}
        onValueChange={onChange}
        showIcon={false}
        className="field-sizing-content h-7 w-auto min-w-[2ch] p-0 text-center font-mono text-xl font-bold focus-visible:px-1 md:text-xl pointer-coarse:h-11 pointer-coarse:min-w-11"
      />
      <span className="text-caption text-muted-foreground" aria-live="polite">
        {fixed ? t('manual') : t('automatic')}
      </span>
      {fixed && (
        <Button
          variant="ghost"
          size="sm"
          data-sheet-edit
          className="h-auto min-h-8 px-1 whitespace-normal pointer-coarse:min-h-11"
          aria-label={t('followLabel', { name: label })}
          onClick={() => {
            onChange(undefined);
            // The button goes away with the manual number: the focus stays on its field
            field.current?.querySelector('input')?.focus();
          }}
        >
          {automatic === null
            ? t('remove')
            : t('follow', { value: bonus ? signed(automatic) : String(automatic) })}
        </Button>
      )}
    </div>
  );
}
