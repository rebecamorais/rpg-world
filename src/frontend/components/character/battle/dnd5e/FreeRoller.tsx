'use client';

import { useId, useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { FlatDie } from '@frontend/components/rolls/FlatDie';
import type { Roller } from '@frontend/components/rolls/roll-request';
import { Button } from '@frontend/components/ui/button';
import { Input } from '@frontend/components/ui/input';
import { cn } from '@frontend/lib/utils';

import { DiceError, type DiceErrorCode } from '@shared/dice/errors';
import { format, parse, principalDie } from '@shared/dice/parse';
import { toCanonical, toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';
import { ROLL_TAGS } from '@shared/systems/dnd5e/dice/tags';

const DICE = [4, 6, 8, 10, 12, 20, 100] as const;

/** The canonical formula of what was typed, whether it has one d20 to roll twice, or the code. */
type Read =
  | { canonical: string; hasD20: boolean; faces?: number; code?: undefined }
  | { code: DiceErrorCode };

function read(text: string, locale: string): Read {
  try {
    const formula = parse(toCanonical(text, locale), { tags: ROLL_TAGS });
    const first = formula.terms.find((term) => term.kind === 'dice');
    return {
      canonical: format(formula),
      hasD20: principalDie(formula) !== null,
      ...(first && { faces: first.faces }),
    };
  } catch (error) {
    if (error instanceof DiceError) return { code: error.code as DiceErrorCode };
    throw error;
  }
}

/**
 * A free roll (rolls design, section 2): one die, or a formula typed with the tags of the screen's
 * language (`1d20 + DES`), checked by the dice engine before it is sent, and sent canonical. Without
 * exactly one d20, advantage and disadvantage don't apply: the roll goes normal, and it says so.
 */
export function FreeRoller({ roller }: { roller: Roller }) {
  const t = useTranslations('rolls');
  const tErrors = useTranslations('characters.actions.diceErrors');
  const locale = useLocale();
  const inputId = useId();
  const errorId = useId();
  const [text, setText] = useState('');
  const [shownError, setShownError] = useState<DiceErrorCode | null>(null);
  const typed = text.trim() ? read(text, locale) : null;
  const ok = typed && typed.code === undefined ? typed : null;
  const noD20 = ok && !ok.hasD20 && roller.mode !== 'normal';

  const rollFormula = () => {
    if (!typed) return setShownError('empty');
    if (typed.code !== undefined) return setShownError(typed.code);
    setShownError(null);
    roller.roll({
      what: `free:${typed.canonical}`,
      title: toLocalized(typed.canonical, locale),
      faces: typed.faces,
      ...(!typed.hasD20 && { mode: 'normal' }),
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-4 gap-2 md:grid-cols-7" aria-label={t('free.dice')}>
        {DICE.map((faces) => {
          const what = `free:1d${faces}`;
          const withMode = faces === 20 && roller.mode !== 'normal';
          const name = [
            t('battle.roll', { what: `d${faces}` }),
            withMode && t(`battle.withMode.${roller.mode as 'advantage'}`),
            roller.party && t('battle.forParty', { name: roller.party }),
          ];
          return (
            <li key={faces}>
              <button
                type="button"
                aria-label={name.filter(Boolean).join(' ')}
                aria-busy={roller.pending === what || undefined}
                onClick={() =>
                  roller.roll({
                    what,
                    title: `1d${faces}`,
                    faces,
                    ...(faces !== 20 && { mode: 'normal' }),
                  })
                }
                className={cn(
                  'focus-ring border-input bg-secondary hover:border-character-flare hover:bg-character-surface active:bg-character-surface flex min-h-18 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border text-sm font-semibold shadow-sm transition-colors motion-safe:active:translate-y-px',
                  roller.pending === what && 'border-character-flare bg-character-surface',
                )}
              >
                <FlatDie faces={faces} size="sm" accent />d{faces}
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-col gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          rollFormula();
        }}
      >
        <label htmlFor={inputId} className="text-sm font-semibold">
          {t('free.formula')}
        </label>
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setShownError(null);
            }}
            placeholder={t('free.placeholder')}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={shownError ? true : undefined}
            aria-describedby={shownError ? errorId : undefined}
            className="h-11 font-mono"
          />
          <Button type="submit" variant="character" className="h-11 shrink-0">
            {t('free.roll')}
          </Button>
        </div>
        {shownError && (
          <p id={errorId} role="alert" className="text-caption text-danger-flare">
            {tErrors.has(shownError as never) ? tErrors(shownError as never) : tErrors('other')}
          </p>
        )}
        {noD20 && <p className="text-caption text-muted-foreground">{t('battle.modeNeedsD20')}</p>}
      </form>
    </div>
  );
}
