'use client';

import type { ReactNode } from 'react';

import { useTranslations } from 'next-intl';

import { ArmorBasePicker } from '@frontend/components/character/inventory/dnd5e/ArmorBasePicker';
import { Button } from '@frontend/components/ui/button';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useInventory } from '@frontend/hooks/useInventory';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { characterTheme } from '@frontend/lib/color-utils';

import type { ArmorClassPart } from '@shared/systems/dnd5e/armor-class';

import { DraftDialogFooter } from '../DraftDialogFooter';
import { ArmorClassValue } from './ArmorClassValue';
import { UntrainedArmorWarning } from './UntrainedArmorWarning';
import type { ArmorClassView } from './useArmorClass';

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);
/** The first part is what the sum starts from; the others are added to it. */
const partValue = ({ value }: ArmorClassPart, index: number) =>
  index === 0 ? value : signed(value);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-label text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Where the AC comes from: the number in force, what the calculation adds up (or why it can't), what
 * it leaves out, and the way between the automatic and the typed number. Both go to the sheet's draft.
 */
export function ArmorClassDialog({
  armorClass,
  onFollow,
  onByHand,
  onCloseAutoFocus,
}: {
  armorClass: ArmorClassView;
  /** Back to the calculated number. */
  onFollow: () => void;
  /** To the sheet's field, to type one. */
  onByHand: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const t = useTranslations('armorClass');
  const tStats = useTranslations('combatStats');
  const tAttributes = useTranslations('attributes');
  const tCommon = useTranslations('common');
  const character = useLoadedCharacter();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  const { inventory } = useInventory(id);
  const { automatic, value, calculated, untrained, loading, itemName, reloadItems } = armorClass;

  const partLabel = (part: ArmorClassPart) => {
    switch (part.source) {
      case 'unarmored':
        return t('parts.unarmored');
      case 'formula':
        return t(`formulas.${part.formula}`);
      case 'ability':
        return tAttributes(part.ability);
      case 'dexterity':
        return part.max === undefined
          ? tAttributes('DEX')
          : t('parts.dexterityMax', { max: part.max });
      case 'magic':
        // Whose bonus: the armor's or the shield's
        return t('parts.magic', { item: itemName(part.ref) });
      default:
        return itemName(part.ref);
    }
  };

  const gaps = !calculated.known
    ? []
    : calculated.notCounted.flatMap((gap) => {
        switch (gap.code) {
          case 'magic-attunement':
            return t('gaps.magicAttunement', { item: itemName(gap.ref), value: gap.value });
          case 'lower-formula':
            return t('gaps.lowerFormula', {
              formula: t(`formulas.${gap.formula}`),
              total: gap.total,
            });
          case 'formula-without-shield':
            return t('gaps.formulaWithoutShield', { formula: t(`formulas.${gap.formula}`) });
          case 'formula-without-edition':
            return t('gaps.formulaWithoutEdition', { formula: t(`formulas.${gap.formula}`) });
          case 'several-classes':
            return t('gaps.severalClasses');
          case 'training-unchecked':
            return t('gaps.trainingUnchecked');
          case 'subclass-unknown':
            return t('gaps.subclassUnknown', {
              formula: t(`formulas.${gap.formula}`),
              subclass: gap.subclass,
            });
          // Said by the training warning
          case 'shield-untrained':
            return [];
        }
      });

  return (
    <DialogContent
      onCloseAutoFocus={onCloseAutoFocus}
      className="character-context border-border bg-background gap-0 p-0 shadow-2xl sm:max-w-[440px]"
      style={characterTheme(character.accentColor).style}
    >
      <DialogHeader className="border-border border-b p-6 pb-4 text-left">
        <DialogTitle>{t('title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('description')}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-6 p-6 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="flex items-baseline gap-2">
            <span className="sr-only">{tStats('armorClass')}</span>
            <span className="font-mono text-3xl font-bold tabular-nums">
              <ArmorClassValue value={value} loading={loading} />
            </span>
            <span className="text-muted-foreground">{t(automatic ? 'automatic' : 'manual')}</span>
          </p>
          {!readOnly && (
            // One button that changes its name, so the focus stays on it
            <Button
              variant="outline"
              className="touch-target"
              onClick={automatic ? onByHand : onFollow}
            >
              {automatic
                ? t('byHand')
                : calculated.known
                  ? t('follow', { value: calculated.total })
                  : t('followUnknown')}
            </Button>
          )}
        </div>

        <Section title={t('calculation')}>
          {calculated.known ? (
            <dl className="border-border divide-border divide-y rounded-lg border">
              {calculated.parts.map((part, index) => (
                <div key={index} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <dt className="min-w-0 break-words">{partLabel(part)}</dt>
                  <dd className="font-mono font-bold tabular-nums">{partValue(part, index)}</dd>
                </div>
              ))}
              <div className="bg-muted/50 flex items-baseline justify-between gap-3 px-3 py-2">
                <dt className="font-semibold">{t('total')}</dt>
                <dd className="font-mono font-bold tabular-nums">{calculated.total}</dd>
              </div>
            </dl>
          ) : loading ? (
            <p className="text-muted-foreground">{t('loading')}</p>
          ) : (
            <div className="flex flex-col items-start gap-2">
              <p>
                {t(`reasons.${calculated.reason}`, {
                  items: calculated.refs.map(itemName).join(', '),
                })}
              </p>
              {calculated.reason === 'choose-base' &&
                calculated.refs.flatMap((ref) => {
                  const entry = inventory?.items.find((i) => i.id === ref);
                  return entry ? [<ArmorBasePicker key={ref} entry={entry} />] : [];
                })}
              {calculated.reason === 'items-unknown' && (
                <Button variant="outline" size="sm" className="touch-target" onClick={reloadItems}>
                  {tCommon('retry')}
                </Button>
              )}
            </div>
          )}
        </Section>

        {untrained.map(({ ref, type }) => (
          <UntrainedArmorWarning
            key={ref}
            name={itemName(ref)}
            type={type}
            edition={character.edition}
          />
        ))}

        <Section title={t('notCounted')}>
          <ul className="text-muted-foreground flex list-disc flex-col gap-1.5 pl-4">
            {gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
            <li>{t('gaps.effects')}</li>
          </ul>
        </Section>
      </div>

      {readOnly ? null : (
        <DraftDialogFooter className="border-border bg-muted/50 border-t p-6">
          <DialogClose asChild>
            <Button variant="character" className="h-9 px-6">
              {tCommon('done')}
            </Button>
          </DialogClose>
        </DraftDialogFooter>
      )}
    </DialogContent>
  );
}
