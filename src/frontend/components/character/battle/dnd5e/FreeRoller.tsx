'use client';

import { useId, useRef, useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { Input } from '@frontend/components/ui/input';
import { SectionCard } from '@frontend/components/ui/section-card';

import { DiceError, type DiceErrorCode } from '@shared/dice/errors';
import { format, parse, principalDie } from '@shared/dice/parse';
import { toCanonical, toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';
import { ROLL_TAGS } from '@shared/systems/dnd5e/dice/tags';

import { RollButton } from '../RollButton';
import type { Roller } from '../roll-request';

const DICE = [4, 6, 8, 10, 12, 20, 100] as const;

/** The canonical formula of what was typed, whether it has one d20 to roll twice, or the code. */
type Read = { canonical: string; hasD20: boolean; code?: undefined } | { code: DiceErrorCode };

function read(text: string, locale: string): Read {
  try {
    const formula = parse(toCanonical(text, locale), { tags: ROLL_TAGS });
    return { canonical: format(formula), hasD20: principalDie(formula) !== null };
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
  const button = useRef<HTMLButtonElement>(null);
  const typed = text.trim() ? read(text, locale) : null;
  const ok = typed && typed.code === undefined ? typed : null;
  const formulaWhat = ok ? `free:${ok.canonical}` : null;
  const noD20 = ok && !ok.hasD20 && roller.mode !== 'normal';

  const rollDie = (faces: number, anchor: HTMLElement) => {
    const what = `free:1d${faces}`;
    roller.roll({ what, title: `1d${faces}`, anchor, ...(faces !== 20 && { mode: 'normal' }) });
  };

  const rollFormula = (anchor: HTMLElement) => {
    if (!typed) return setShownError('empty');
    if (typed.code !== undefined) return setShownError(typed.code);
    setShownError(null);
    roller.roll({
      what: `free:${typed.canonical}`,
      title: toLocalized(typed.canonical, locale),
      anchor,
      ...(!typed.hasD20 && { mode: 'normal' }),
    });
  };

  return (
    <SectionCard>
      <SectionCard.Header>
        <SectionCard.Title icon="Dices">{t('free.title')}</SectionCard.Title>
      </SectionCard.Header>
      <SectionCard.Body className="flex flex-col gap-3">
        <ul className="flex flex-wrap gap-2" aria-label={t('free.dice')}>
          {DICE.map((faces) => {
            const what = `free:1d${faces}`;
            return (
              <li key={faces} className="flex flex-col items-center gap-1">
                <RollButton
                  what={`1d${faces}`}
                  mode={faces === 20 ? roller.mode : 'normal'}
                  party={roller.party}
                  busy={roller.pending === what}
                  disabled={roller.pending !== null && roller.pending !== what}
                  onRoll={(anchor) => rollDie(faces, anchor)}
                />
                <span className="text-caption text-muted-foreground font-mono" aria-hidden="true">
                  d{faces}
                </span>
              </li>
            );
          })}
        </ul>
        <form
          className="flex flex-col gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (button.current) rollFormula(button.current);
          }}
        >
          <label htmlFor={inputId} className="text-label text-muted-foreground">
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
              className="font-mono"
            />
            <RollButton
              what={ok ? toLocalized(ok.canonical, locale) : t('free.formula')}
              mode={ok && !ok.hasD20 ? 'normal' : roller.mode}
              party={roller.party}
              busy={formulaWhat !== null && roller.pending === formulaWhat}
              disabled={roller.pending !== null && roller.pending !== formulaWhat}
              onRoll={rollFormula}
            />
            <button ref={button} type="submit" hidden tabIndex={-1} aria-hidden="true" />
          </div>
          {shownError && (
            <p id={errorId} role="alert" className="text-caption text-danger-flare">
              {tErrors.has(shownError as never) ? tErrors(shownError as never) : tErrors('other')}
            </p>
          )}
          {noD20 && (
            <p className="text-caption text-muted-foreground">{t('battle.modeNeedsD20')}</p>
          )}
        </form>
      </SectionCard.Body>
    </SectionCard>
  );
}
