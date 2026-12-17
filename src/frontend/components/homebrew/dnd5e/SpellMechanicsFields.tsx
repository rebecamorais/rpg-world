'use client';

import { type ReactNode, useId } from 'react';

import { useTranslations } from 'next-intl';
import { flushSync } from 'react-dom';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { Input } from '@frontend/components/ui/input';
import { Label } from '@frontend/components/ui/label';
import { SelectField } from '@frontend/components/ui/select-field';

import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import {
  MAX_SPELL_EFFECTS,
  SPELL_SAVE_ABILITIES,
  SPELL_SAVE_SUCCESSES,
} from '@shared/systems/dnd5e/content/spell-mechanics.schema';

import {
  CHARACTER_LEVELS,
  EMPTY_MECHANICS,
  FORMULA_MAX,
  type GrowthDraft,
  type GrowthMode,
  type LineDraft,
  type MechanicsDraft,
  type MechanicsProblem,
  growthMisfits,
  growthModesOf,
  newLine,
  newProjectiles,
} from './spell-mechanics-draft';

const GATES = ['none', 'melee', 'ranged', 'save'] as const;

interface Props {
  /** Null: the spell has only its text. */
  value: MechanicsDraft | null;
  onChange: (value: MechanicsDraft | null) => void;
  /** What "Remove mechanics" took out of this form, to bring back. */
  removed: MechanicsDraft | null;
  onRemove: (removed: MechanicsDraft) => void;
  /** The spell's level: a cantrip grows with the character, any other with the slot. */
  level: number | null;
  /** The card's damage type, where a new damage line starts. */
  damageType: LineDraft['damageType'];
  /** By the field's path in the block; empty until the person tries to save. */
  problems: Record<string, MechanicsProblem>;
  /** Part of the saved mechanics of a damaged entry couldn't be read: saving leaves it out. */
  lost?: boolean;
}

/**
 * The optional part of the spell form that says in numbers what the description says in words: an
 * attack or a save, the damage and healing, and how they grow. Closed until asked for, and each
 * field shows only when the choice before it needs it. Nothing is read out of the description.
 */
export function SpellMechanicsFields({
  value,
  onChange,
  removed,
  onRemove,
  level,
  damageType,
  problems,
  lost = false,
}: Props) {
  const t = useTranslations('homebrew.spellForm.mechanics');
  const tData = useTranslations('spellsData');
  const tAttributes = useTranslations('attributes');
  const id = useId();
  const at = (path: string) => `${id}-${path}`;

  /** The pressed button goes away with the change: the focus goes on to what took its place. */
  const changeAndFocus = (change: () => void, path: string) => {
    flushSync(change);
    document.getElementById(at(path))?.focus();
  };

  const errorText = (path: string) =>
    problems[path] && (
      <p id={at(`${path}-error`)} className="text-danger-flare text-caption">
        {t(`errors.${problems[path]}`)}
      </p>
    );
  /** The error comes last: the form reads it from there. */
  const described = (path: string, hint?: string) => ({
    'aria-invalid': !!problems[path],
    'aria-describedby':
      [hint && at(hint), problems[path] && at(`${path}-error`)].filter(Boolean).join(' ') ||
      undefined,
  });

  const frame = (content: ReactNode) => (
    <fieldset
      className="border-border flex min-w-0 flex-col gap-3 rounded-lg border p-3"
      aria-describedby={at('hint')}
    >
      <legend className="text-label text-muted-foreground px-1">{t('title')}</legend>
      <p id={at('hint')} className="text-muted-foreground text-caption">
        {t('hint')}
      </p>
      {/* Mounted before it says anything, in the same place open or closed: then it is read. Empty,
          it gives back the gap before it, and it is never display:none */}
      <div role="status" className="empty:-mt-3">
        {!value && removed && <p className="text-caption">{t('removed')}</p>}
      </div>
      {lost && <p className="text-danger-flare text-caption">{t('lost')}</p>}
      {content}
    </fieldset>
  );

  if (!value) {
    return frame(
      <>
        <div className="flex flex-wrap gap-2">
          {removed && (
            <Button
              id={at('bring-back')}
              type="button"
              variant="outline"
              size="sm"
              className="pointer-coarse:h-11"
              onClick={() => changeAndFocus(() => onChange(removed), 'attack-or-save')}
            >
              {t('bringBack')}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-8 max-w-full py-1.5 text-left whitespace-normal pointer-coarse:min-h-11"
            onClick={() => changeAndFocus(() => onChange(EMPTY_MECHANICS), 'attack-or-save')}
          >
            <AppIcon name="Plus" aria-hidden="true" />
            {t('add')}
          </Button>
        </div>
      </>,
    );
  }

  const set = (changes: Partial<MechanicsDraft>) => onChange({ ...value, ...changes });
  const setLine = (line: LineDraft, changes: Partial<LineDraft>) =>
    set({ lines: value.lines.map((other) => (other === line ? { ...line, ...changes } : other)) });
  const addLine = (kind: LineDraft['kind']) =>
    changeAndFocus(
      () => set({ lines: [...value.lines, newLine(value, kind, damageType)] }),
      `effects.${value.lines.length}.formula`,
    );

  const growth = (
    path: string,
    draft: GrowthDraft,
    change: (growth: GrowthDraft) => void,
    /** A count of projectiles, not dice. */
    isCount = false,
  ) => {
    const misfits = growthMisfits(draft, level);
    const modes = growthModesOf(level);
    const addPath = `${path}.scaling.add`;
    const field = (
      fieldPath: string,
      label: string,
      text: string,
      type: (text: string) => void,
      hint: string,
    ) => (
      <div key={fieldPath} className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={at(fieldPath)}>{label}</Label>
        <Input
          id={at(fieldPath)}
          value={text}
          inputMode={isCount ? 'numeric' : undefined}
          maxLength={isCount ? 3 : FORMULA_MAX}
          autoComplete="off"
          autoCapitalize="none"
          onChange={(e) => type(e.target.value)}
          {...described(fieldPath, hint)}
        />
      </div>
    );
    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={at(`${path}.growth`)}>{t('growthLabel')}</Label>
          <SelectField
            id={at(`${path}.growth`)}
            value={draft.mode}
            onValueChange={(mode) => change({ ...draft, mode: mode as GrowthMode })}
            // The kind that no longer fits stays listed while it is the one chosen: nothing is lost
            options={[...modes, ...(misfits ? [draft.mode] : [])].map((mode) => ({
              value: mode,
              label: t(`growthModes.${mode}`),
            }))}
            aria-invalid={misfits}
            aria-describedby={misfits ? at(`${path}.growth-error`) : undefined}
          />
          {misfits && (
            <p id={at(`${path}.growth-error`)} className="text-danger-flare text-caption">
              {t(level === 0 ? 'errors.slotOnCantrip' : 'errors.characterOnLevelled')}
            </p>
          )}
        </div>
        {(draft.mode === 'slot1' || draft.mode === 'slot2') && (
          <div className="flex flex-col gap-1.5">
            {field(
              addPath,
              t(`addPer.${draft.mode}`),
              draft.add,
              (add) => change({ ...draft, add }),
              `${addPath}-hint`,
            )}
            <p id={at(`${addPath}-hint`)} className="text-muted-foreground text-caption">
              {t(isCount ? 'addCountHint' : 'addHint')}
            </p>
            {errorText(addPath)}
          </div>
        )}
        {draft.mode === 'character' && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-3 gap-3">
              {CHARACTER_LEVELS.map((step) =>
                field(
                  `${path}.scaling.at.${step}`,
                  t('atLevel', { level: step }),
                  draft.at[step],
                  (text) => change({ ...draft, at: { ...draft.at, [step]: text } }),
                  `${path}.at-hint`,
                ),
              )}
            </div>
            <p id={at(`${path}.at-hint`)} className="text-muted-foreground text-caption">
              {t(isCount ? 'atCountHint' : 'atHint')}
            </p>
            {CHARACTER_LEVELS.map((step) => {
              const stepPath = `${path}.scaling.at.${step}`;
              return (
                problems[stepPath] && (
                  <p
                    key={step}
                    id={at(`${stepPath}-error`)}
                    className="text-danger-flare text-caption"
                  >
                    {t('atLevel', { level: step })}: {t(`errors.${problems[stepPath]}`)}
                  </p>
                )
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const checkbox = (checked: boolean, onToggle: (on: boolean) => void, label: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="focus-ring accent-primary size-4 shrink-0"
      />
      {label}
    </label>
  );

  const lineField = (line: LineDraft, index: number) => {
    const path = `effects.${index}`;
    const title =
      value.lines.length > 1
        ? t('lineNumbered', { kind: t(`kinds.${line.kind}`), number: index + 1 })
        : t(`kinds.${line.kind}`);
    return (
      <div
        key={line.id}
        role="group"
        aria-label={title}
        className="border-border bg-muted/40 flex flex-col gap-3 rounded-lg border p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-label text-muted-foreground">{title}</p>
          <Button
            type="button"
            variant="destructive-ghost"
            size="sm"
            className="pointer-coarse:h-11"
            aria-label={t('removeLine', { line: title })}
            onClick={() =>
              changeAndFocus(
                () => set({ lines: value.lines.filter((other) => other !== line) }),
                'add-damage',
              )
            }
          >
            <AppIcon name="Trash2" aria-hidden="true" />
            {t('remove')}
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={at(`${path}.formula`)}>{t('dice')}</Label>
          <Input
            id={at(`${path}.formula`)}
            value={line.formula}
            maxLength={FORMULA_MAX}
            autoComplete="off"
            autoCapitalize="none"
            onChange={(e) => setLine(line, { formula: e.target.value })}
            {...described(`${path}.formula`, `${path}-dice-hint`)}
          />
          <p id={at(`${path}-dice-hint`)} className="text-muted-foreground text-caption">
            {t(level === 0 ? 'diceHintCantrip' : 'diceHint')}
          </p>
          {errorText(`${path}.formula`)}
        </div>
        {line.kind === 'damage' && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={at(`${path}.type`)}>{t('type')}</Label>
            <SelectField
              id={at(`${path}.type`)}
              value={line.damageType}
              placeholder={t('choose')}
              onValueChange={(type) =>
                setLine(line, { damageType: type as LineDraft['damageType'] })
              }
              options={DAMAGE_TYPES.map((type) => ({
                value: type,
                label: tData(`damageTypes.${type}`),
              }))}
              {...described(`${path}.damageType`)}
            />
            {errorText(`${path}.damageType`)}
          </div>
        )}
        {checkbox(line.addAbility, (addAbility) => setLine(line, { addAbility }), t('addAbility'))}
        {growth(path, line.growth, (next) => setLine(line, { growth: next }))}
      </div>
    );
  };

  const full = value.lines.length >= MAX_SPELL_EFFECTS;
  const { projectiles, kept } = value;

  return frame(
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={at('attack-or-save')}>{t('attackOrSave')}</Label>
        <SelectField
          id={at('attack-or-save')}
          value={value.gate}
          onValueChange={(gate) => set({ gate: gate as MechanicsDraft['gate'] })}
          options={GATES.map((gate) => ({ value: gate, label: t(`gates.${gate}`) }))}
          {...described('effects')}
        />
        {errorText('effects')}
      </div>
      {value.gate === 'save' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={at('ability')}>{t('ability')}</Label>
            <SelectField
              id={at('ability')}
              value={value.ability}
              placeholder={t('choose')}
              onValueChange={(ability) => set({ ability: ability as MechanicsDraft['ability'] })}
              options={SPELL_SAVE_ABILITIES.map((key) => ({ value: key, label: tAttributes(key) }))}
              {...described('save.ability')}
            />
            {errorText('save.ability')}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={at('success')}>{t('onSuccess')}</Label>
            <SelectField
              id={at('success')}
              value={value.onSuccess}
              placeholder={t('choose')}
              onValueChange={(next) => set({ onSuccess: next as MechanicsDraft['onSuccess'] })}
              options={SPELL_SAVE_SUCCESSES.map((key) => ({
                value: key,
                label: t(`successes.${key}`),
              }))}
              {...described('save.onSuccess')}
            />
            {errorText('save.onSuccess')}
          </div>
        </div>
      )}

      {value.lines.map(lineField)}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-2">
          {(['damage', 'healing'] as const).map((kind) => (
            <Button
              key={kind}
              id={at(`add-${kind}`)}
              type="button"
              variant="outline"
              size="sm"
              className="pointer-coarse:h-11"
              disabled={full}
              onClick={() => addLine(kind)}
            >
              <AppIcon name="Plus" aria-hidden="true" />
              {t(`addLine.${kind}`)}
            </Button>
          ))}
        </div>
        {full && (
          <p className="text-muted-foreground text-caption">
            {t('linesFull', { max: MAX_SPELL_EFFECTS })}
          </p>
        )}
      </div>

      {/* Each dart rolls the lines: with none there is nothing to repeat */}
      {(value.lines.length > 0 || projectiles) &&
        checkbox(
          projectiles !== null,
          (on) => set({ projectiles: on ? newProjectiles() : null }),
          t('projectiles'),
        )}
      {projectiles && (
        <div
          role="group"
          aria-label={t('projectilesTitle')}
          className="border-border bg-muted/40 flex flex-col gap-3 rounded-lg border p-3"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={at('projectiles.count')}>{t('count')}</Label>
            <Input
              id={at('projectiles.count')}
              value={projectiles.count}
              inputMode="numeric"
              maxLength={3}
              autoComplete="off"
              onChange={(e) => set({ projectiles: { ...projectiles, count: e.target.value } })}
              {...described(
                problems.projectiles ? 'projectiles' : 'projectiles.count',
                'count-hint',
              )}
            />
            <p id={at('count-hint')} className="text-muted-foreground text-caption">
              {t('countHint')}
            </p>
            {errorText('projectiles') || errorText('projectiles.count')}
          </div>
          {growth(
            'projectiles',
            projectiles.growth,
            (next) => set({ projectiles: { ...projectiles, growth: next } }),
            true,
          )}
        </div>
      )}

      {(kept.repeats || kept.partial) && (
        <p className="text-muted-foreground text-caption">
          {[kept.repeats && t('keptRepeats'), kept.partial && t('keptPartial'), t('kept')]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}

      <Button
        type="button"
        variant="destructive-ghost"
        size="sm"
        className="-ml-3 self-start pointer-coarse:h-11"
        onClick={() => changeAndFocus(() => onRemove(value), 'bring-back')}
      >
        <AppIcon name="Trash2" aria-hidden="true" />
        {t('removeAll')}
      </Button>
    </>,
  );
}
