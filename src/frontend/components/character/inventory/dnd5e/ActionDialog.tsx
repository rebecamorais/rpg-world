'use client';

import { useEffect, useId, useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { Input } from '@frontend/components/ui/input';
import { Label } from '@frontend/components/ui/label';
import { SelectField } from '@frontend/components/ui/select-field';
import { useDiscardGuard } from '@frontend/hooks/useDiscardGuard';

import { DiceError, type DiceErrorCode } from '@shared/dice/errors';
import { withAttackAbility } from '@shared/systems/dnd5e/actions/effective-attack';
import type { ActionAttack, ActionDamage } from '@shared/systems/dnd5e/actions/generated-actions';
import {
  MAX_ACTION_NAME,
  MAX_DAMAGE_LINES,
  attackProblem,
  damageProblem,
} from '@shared/systems/dnd5e/actions/saved-actions';
import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import { saveFormula } from '@shared/systems/dnd5e/dice/formula';
import { toCanonical, toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';

/** What the dialog edits: a name and formulas, as saved (canonical text, `v: 1`). */
export interface ActionDraft {
  name: string;
  /** An Unarmed Strike: it takes the class's critical range like a weapon. */
  unarmed?: true;
  attack?: ActionAttack;
  damage?: ActionDamage[];
}

interface DamageField {
  formula: string;
  type: string;
  versatile?: boolean;
}

/** A canonical formula from what was typed, or the engine's code for why not. */
function read(
  text: string,
  locale: string,
  problem: (saved: { v: 1; formula: string }) => DiceErrorCode | null,
): { v: 1; formula: string } | DiceErrorCode {
  try {
    const saved = saveFormula(text, locale);
    return problem(saved) ?? saved;
  } catch (error) {
    if (error instanceof DiceError) return error.code;
    throw error;
  }
}

/** The STR or DEX tag a formula uses, for the selector; null when it has neither. */
function abilityIn(text: string, locale: string): 'STR' | 'DEX' | null {
  const canonical = toCanonical(text, locale);
  if (/\bDEX\b/.test(canonical)) return 'DEX';
  if (/\bSTR\b/.test(canonical)) return 'STR';
  return null;
}

/**
 * Edits one action: its name, the attack formula and the damage lines, typed with the tags of the
 * screen's language (`DES`, `prof`...) and saved canonical. The dice engine checks every formula
 * here, as the server does on save. The STR / DEX selector swaps the tag inside the attack's text,
 * in plain sight (the written formula is what rolls, F13).
 */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  initial,
  onSave,
  style,
  allowUnarmed = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initial: ActionDraft;
  onSave: (draft: ActionDraft) => void;
  style?: React.CSSProperties;
  /** An action with no item may be marked as an Unarmed Strike. */
  allowUnarmed?: boolean;
}) {
  const { closeOrAsk, onDirtyChange } = useDiscardGuard({
    open,
    onClose: () => onOpenChange(false),
  });
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : closeOrAsk())}>
      {open && (
        <ActionForm
          title={title}
          initial={initial}
          style={style}
          allowUnarmed={allowUnarmed}
          onDirtyChange={onDirtyChange}
          onSave={(draft) => {
            onSave(draft);
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

function ActionForm({
  title,
  initial,
  onSave,
  style,
  allowUnarmed,
  onDirtyChange,
}: {
  title: string;
  initial: ActionDraft;
  onSave: (draft: ActionDraft) => void;
  style?: React.CSSProperties;
  allowUnarmed: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const t = useTranslations('characters.actions');
  const tAttributes = useTranslations('attributes');
  const tDamage = useTranslations('spellsData.damageTypes');
  const locale = useLocale();
  const id = useId();
  const [name, setName] = useState(initial.name);
  const [attack, setAttack] = useState(
    initial.attack ? toLocalized(initial.attack.formula, locale) : '',
  );
  const [damage, setDamage] = useState<DamageField[]>(
    (initial.damage ?? []).map((line) => ({ ...line, formula: toLocalized(line.formula, locale) })),
  );
  const [submitted, setSubmitted] = useState(false);
  const [unarmed, setUnarmed] = useState(initial.unarmed === true);
  const typed = JSON.stringify([name, attack, damage, unarmed]);
  const [opened] = useState(typed);
  const dirty = typed !== opened;
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const nameError = name.trim() ? null : t('errors.nameRequired');
  const attackRead = attack.trim() ? read(attack, locale, attackProblem) : null;
  const damageRead = damage.map((line) => read(line.formula, locale, damageProblem));
  const nothing = !attack.trim() && damage.length === 0;
  const diceMessage = (code: DiceErrorCode) =>
    t.has(`diceErrors.${code}` as never) ? t(`diceErrors.${code}` as never) : t('diceErrors.other');
  const attackError = typeof attackRead === 'string' ? diceMessage(attackRead) : null;
  const damageErrors = damageRead.map((r) => (typeof r === 'string' ? diceMessage(r) : null));
  const valid = !nameError && !attackError && damageErrors.every((e) => !e) && !nothing;
  const ability = abilityIn(attack, locale);

  const submit = () => {
    setSubmitted(true);
    if (!valid) return;
    onSave({
      name: name.trim(),
      ...(allowUnarmed && unarmed && { unarmed: true }),
      ...(attackRead && typeof attackRead !== 'string' && { attack: attackRead }),
      ...(damage.length > 0 && {
        damage: damage.map((line, i) => ({
          ...(damageRead[i] as { v: 1; formula: string }),
          type: line.type,
          ...(line.versatile && { versatile: true }),
        })),
      }),
    });
  };

  const setLine = (index: number, patch: Partial<DamageField>) =>
    setDamage((lines) => lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  // Errors show once the person tried to save, or for a formula already typed in
  const show = (error: string | null, text = 'x') => (submitted || text.trim() ? error : null);

  return (
    <DialogContent className="character-context sm:max-w-lg" style={style}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t('dialogHint')}</DialogDescription>
      </DialogHeader>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('name')}</Label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={MAX_ACTION_NAME}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={submitted && !!nameError}
            aria-describedby={submitted && nameError ? `${id}-name-error` : undefined}
          />
          {submitted && nameError && (
            <p id={`${id}-name-error`} className="text-danger-flare text-caption">
              {nameError}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-attack`}>{t('attack')}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={`${id}-attack`}
              value={attack}
              onChange={(e) => setAttack(e.target.value)}
              placeholder={toLocalized('1d20 + PROF + STR', locale)}
              className="font-mono"
              aria-invalid={!!show(attackError, attack)}
              aria-describedby={`${id}-attack-hint ${id}-attack-error`}
            />
            {ability && (
              <SelectField
                aria-label={t('ability')}
                value={ability}
                onValueChange={(next) =>
                  setAttack(
                    toLocalized(
                      withAttackAbility(toCanonical(attack, locale), next as 'STR' | 'DEX'),
                      locale,
                    ),
                  )
                }
                options={(['STR', 'DEX'] as const).map((key) => ({
                  value: key,
                  label: tAttributes(key),
                }))}
                className="w-36 shrink-0"
              />
            )}
          </div>
          <p id={`${id}-attack-hint`} className="text-muted-foreground text-caption">
            {t('formulaHint')}
          </p>
          <p id={`${id}-attack-error`} className="text-danger-flare text-caption" role="alert">
            {show(attackError, attack)}
          </p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-label text-muted-foreground mb-1.5">{t('damage')}</legend>
          {damage.map((line, index) => (
            <div key={index} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input
                  aria-label={t('damageLine', { number: index + 1 })}
                  value={line.formula}
                  onChange={(e) => setLine(index, { formula: e.target.value })}
                  className="font-mono"
                  aria-invalid={!!show(damageErrors[index], line.formula)}
                />
                <SelectField
                  aria-label={t('damageType', { number: index + 1 })}
                  value={line.type}
                  onValueChange={(type) => setLine(index, { type })}
                  options={DAMAGE_TYPES.map((type) => ({ value: type, label: tDamage(type) }))}
                  className="w-36 shrink-0"
                />
                <Button
                  type="button"
                  variant="destructive-ghost"
                  size="icon"
                  aria-label={t('removeDamage', { number: index + 1 })}
                  onClick={() => setDamage((lines) => lines.filter((_, i) => i !== index))}
                >
                  <AppIcon name="Trash2" aria-hidden="true" />
                </Button>
              </div>
              {show(damageErrors[index], line.formula) && (
                <p className="text-danger-flare text-caption" role="alert">
                  {damageErrors[index]}
                </p>
              )}
            </div>
          ))}
          {damage.length < MAX_DAMAGE_LINES && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() =>
                setDamage((lines) => [
                  ...lines,
                  { formula: '', type: lines[0]?.type ?? 'piercing' },
                ])
              }
            >
              <AppIcon name="Plus" aria-hidden="true" />
              {t('addDamage')}
            </Button>
          )}
        </fieldset>

        {allowUnarmed && (
          <label className="flex min-h-11 cursor-pointer items-start gap-2 py-1 text-sm">
            <input
              type="checkbox"
              checked={unarmed}
              onChange={(e) => setUnarmed(e.target.checked)}
              className="focus-ring accent-character-flare mt-0.5 size-4 shrink-0"
            />
            <span className="flex flex-col">
              <span>{t('unarmed')}</span>
              <span className="text-muted-foreground text-caption">{t('unarmedHint')}</span>
            </span>
          </label>
        )}

        {submitted && nothing && (
          <p className="text-danger-flare text-caption" role="alert">
            {t('errors.nothingToRoll')}
          </p>
        )}

        <DialogFooter>
          <Button type="submit" variant="character">
            {t('done')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
