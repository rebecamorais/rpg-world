'use client';

import { useEffect, useId, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { Input } from '@frontend/components/ui/input';
import { Label } from '@frontend/components/ui/label';
import { SelectField } from '@frontend/components/ui/select-field';
import { Textarea } from '@frontend/components/ui/textarea';
import type { Spell } from '@frontend/types/spells';

import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import { EDITIONS } from '@shared/systems/dnd5e/content/editions';
import {
  HOMEBREW_SPELL_DESCRIPTION_MAX,
  HOMEBREW_SPELL_HIGHER_LEVEL_MAX,
  HOMEBREW_SPELL_NAME_MAX,
  HOMEBREW_SPELL_SHORT_TEXT_MAX,
  type HomebrewSpellInput,
  SPELL_CASTING_TIMES,
  SPELL_COMPONENTS,
  SPELL_DURATION_UNITS,
  SPELL_LIST_CLASSES,
  SPELL_RANGE_UNITS,
  SPELL_SCHOOLS,
  homebrewSpellInputSchema,
} from '@shared/systems/dnd5e/homebrew/homebrew-spell';

import { HomebrewConflict } from '../HomebrewConflict';
import { changedFields } from '../homebrew-form';
import { useFormErrors } from '../useFormErrors';
import type { EditConflict } from '../useHomebrewEditor';
import { SpellMechanicsFields } from './SpellMechanicsFields';
import {
  type MechanicsDraft,
  anyGrowthMisfits,
  mechanicsDraftOf,
  mechanicsInputOf,
  mechanicsParts,
  mechanicsProblems,
} from './spell-mechanics-draft';

type ClassId = (typeof SPELL_LIST_CLASSES)[number];
type Component = (typeof SPELL_COMPONENTS)[number];
type CastingTime = (typeof SPELL_CASTING_TIMES)[number];
type RangeUnit = (typeof SPELL_RANGE_UNITS)[number];
type DurationUnit = (typeof SPELL_DURATION_UNITS)[number];

/** The units that take a number, as the schema has them. */
const CASTING_WITH_VALUE: readonly CastingTime[] = ['minute', 'hour'];
const RANGE_WITH_VALUE: readonly RangeUnit[] = ['feet', 'mile'];
const DURATION_WITH_VALUE: readonly DurationUnit[] = ['round', 'minute', 'hour', 'day'];
const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const NO_DAMAGE = 'none';

/** The form's fields, as typed: numbers stay text until saved. */
interface Draft {
  name: string;
  edition: (typeof EDITIONS)[number];
  /** Empty only for a damaged entry whose level can't be read: the person has to say it. */
  level: number | null;
  school: (typeof SPELL_SCHOOLS)[number];
  classes: ClassId[];
  components: Component[];
  material: string;
  castingTime: CastingTime;
  castingValue: string;
  trigger: string;
  rangeUnit: RangeUnit;
  rangeValue: string;
  durationUnit: DurationUnit;
  durationValue: string;
  concentration: boolean;
  ritual: boolean;
  damageType: (typeof DAMAGE_TYPES)[number] | typeof NO_DAMAGE;
  description: string;
  higherLevel: string;
  /** Null: the spell has only its text. */
  mechanics: MechanicsDraft | null;
}

const EMPTY: Draft = {
  name: '',
  edition: '2024',
  level: 1,
  school: 'evocation',
  classes: [],
  components: ['V', 'S'],
  material: '',
  castingTime: 'action',
  castingValue: '1',
  trigger: '',
  rangeUnit: 'feet',
  rangeValue: '60',
  durationUnit: 'instantaneous',
  durationValue: '',
  concentration: false,
  ritual: false,
  damageType: NO_DAMAGE,
  description: '',
  higherLevel: '',
  mechanics: null,
};

const pick = <T extends string>(values: readonly T[], value: unknown, fallback: T): T =>
  values.includes(value as T) ? (value as T) : fallback;
const text = (value: number | null | undefined) => (value == null ? '' : String(value));

function draftOf(spell: Spell | null, edition: Draft['edition']): Draft {
  if (!spell) return { ...EMPTY, edition };
  return {
    name: spell.name,
    edition: spell.edition ?? edition,
    level: spell.homebrew?.levelUnknown ? null : spell.level,
    school: pick(SPELL_SCHOOLS, spell.school, EMPTY.school),
    classes: (spell.classes ?? []).filter((c): c is ClassId =>
      (SPELL_LIST_CLASSES as readonly string[]).includes(c),
    ),
    components: (spell.components ?? []).filter((c): c is Component =>
      (SPELL_COMPONENTS as readonly string[]).includes(c),
    ),
    material: spell.material ?? '',
    castingTime: pick(SPELL_CASTING_TIMES, spell.castingTime, EMPTY.castingTime),
    castingValue: text(spell.castingValue) || '1',
    trigger: spell.trigger ?? '',
    rangeUnit: pick(SPELL_RANGE_UNITS, spell.rangeUnit, EMPTY.rangeUnit),
    rangeValue: text(spell.rangeValue),
    durationUnit: pick(SPELL_DURATION_UNITS, spell.durationUnit, EMPTY.durationUnit),
    durationValue: text(spell.durationValue),
    concentration: spell.concentration ?? false,
    ritual: spell.ritual ?? false,
    damageType: (DAMAGE_TYPES as readonly string[]).includes(spell.damageType ?? '')
      ? (spell.damageType as Draft['damageType'])
      : NO_DAMAGE,
    description: spell.description ?? '',
    higherLevel: spell.higherLevel ?? '',
    // A damaged entry's block isn't served as its mechanics: the form gets what could be read
    mechanics: mechanicsDraftOf(spell.mechanics ?? spell.homebrew?.salvagedMechanics),
  };
}

const whole = (value: string) => (value.trim() === '' ? undefined : Number(value.trim()));

/** What the server gets: only the fields that apply, the empty ones left out. */
function inputOf(draft: Draft): unknown {
  const castingValue = CASTING_WITH_VALUE.includes(draft.castingTime)
    ? whole(draft.castingValue)
    : 1;
  return {
    name: draft.name,
    edition: draft.edition,
    level: draft.level,
    school: draft.school,
    classes: draft.classes,
    components: draft.components,
    ...(draft.components.includes('M') && draft.material.trim() && { material: draft.material }),
    castingTime: draft.castingTime,
    castingValue,
    // The trigger field shows only for a reaction or a bonus action: hidden, it isn't saved
    ...((draft.castingTime === 'reaction' || draft.castingTime === 'bonus_action') &&
      draft.trigger.trim() && { trigger: draft.trigger }),
    rangeUnit: draft.rangeUnit,
    ...(RANGE_WITH_VALUE.includes(draft.rangeUnit) && { rangeValue: whole(draft.rangeValue) }),
    durationUnit: draft.durationUnit,
    ...(DURATION_WITH_VALUE.includes(draft.durationUnit) && {
      durationValue: whole(draft.durationValue),
    }),
    concentration: draft.concentration,
    ritual: draft.ritual,
    ...(draft.damageType !== NO_DAMAGE && { damageType: draft.damageType }),
    description: draft.description,
    ...(draft.higherLevel.trim() && { higherLevel: draft.higherLevel }),
    // Always said: left out, the server takes it for a tab that doesn't know the field and keeps it
    mechanics: draft.mechanics && mechanicsInputOf(draft.mechanics),
  };
}

/** The draft with the mechanics in the parts the conflict notice names. */
const comparable = ({ mechanics, ...rest }: Draft) => ({ ...rest, ...mechanicsParts(mechanics) });

type FieldError =
  | 'level'
  | 'name'
  | 'material'
  | 'castingValue'
  | 'trigger'
  | 'rangeValue'
  | 'durationValue'
  | 'description'
  | 'higherLevel';

const FIELDS: readonly FieldError[] = [
  'level',
  'name',
  'material',
  'castingValue',
  'trigger',
  'rangeValue',
  'durationValue',
  'description',
  'higherLevel',
];

/** The first problem of each field, by the schema's path. */
function errorsOf(input: unknown): Partial<Record<FieldError, true>> {
  const result = homebrewSpellInputSchema.safeParse(input);
  if (result.success) return {};
  const errors: Partial<Record<FieldError, true>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as FieldError;
    if (FIELDS.includes(field)) errors[field] = true;
  }
  return errors;
}

interface Props {
  /** The spell being edited, or null to create one. */
  spell: Spell | null;
  saving: boolean;
  /** A server error already in the person's words (the name is taken, the limit). */
  serverError: string | null;
  /** The edit was refused because the entry changed or was deleted meanwhile. */
  conflict?: EditConflict<Spell> | null;
  onLoadLatest?: (latest: Spell) => void;
  onSave: (input: HomebrewSpellInput) => void;
  onCancel: () => void;
  /** Whether something typed isn't saved yet, so the dialog can ask before closing. */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Create or edit a homebrew spell with the fields the spellbook already shows for an SRD spell, in
 * the SRD's own words (schools, classes, units), and optionally its mechanics in numbers (R401).
 * Nothing rolls from them yet (#400).
 */
export function HomebrewSpellDialog({
  spell,
  saving,
  serverError,
  conflict = null,
  onLoadLatest,
  onSave,
  onCancel,
  onDirtyChange,
}: Props) {
  const t = useTranslations('homebrew.spellForm');
  const tForm = useTranslations('homebrew.form');
  const tSpells = useTranslations('homebrew.spells');
  const tHomebrew = useTranslations('homebrew');
  const tData = useTranslations('spellsData');
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(spell, '2024'));
  const [submitted, setSubmitted] = useState(false);
  const [removedMechanics, setRemovedMechanics] = useState<MechanicsDraft | null>(null);
  const dirty = changedFields(comparable(draftOf(spell, '2024')), comparable(draft)).length > 0;
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const toggleIn = <K extends 'classes' | 'components'>(
    key: K,
    value: Draft[K][number],
    on: boolean,
  ) =>
    set(
      key,
      (on
        ? [...draft[key], value]
        : (draft[key] as string[]).filter((v) => v !== value)) as Draft[K],
    );

  const input = inputOf(draft);
  const errors = submitted ? errorsOf(input) : {};

  const { formRef, showErrors, announcement, clearAnnouncement } = useFormErrors();
  const submit = () => {
    const result = homebrewSpellInputSchema.safeParse(input);
    if (result.success) onSave(result.data);
    else showErrors(() => setSubmitted(true));
  };
  const loadLatest = (latest: Spell) => {
    setDraft(draftOf(latest, '2024'));
    setRemovedMechanics(null);
    setSubmitted(false);
    onLoadLatest?.(latest);
    // The button that was pressed goes away with the choice: back to the form's start
    formRef.current?.querySelector('input')?.focus();
  };
  const fieldLabels: Record<keyof ReturnType<typeof comparable>, string> = {
    name: tForm('name'),
    edition: tForm('edition'),
    level: t('level'),
    school: t('school'),
    classes: t('classes'),
    components: t('components'),
    material: t('material'),
    castingTime: t('castingTime'),
    castingValue: t('castingTime'),
    trigger: t('trigger'),
    rangeUnit: t('range'),
    rangeValue: t('range'),
    durationUnit: t('duration'),
    durationValue: t('duration'),
    concentration: t('concentration'),
    ritual: t('ritual'),
    damageType: t('damageType'),
    description: t('text'),
    higherLevel: t('higherLevel'),
    mechanicsGate: t('mechanics.attackOrSave'),
    mechanicsLines: t('mechanics.conflict.lines'),
    mechanicsProjectiles: t('mechanics.projectilesTitle'),
    mechanicsKept: t('mechanics.title'),
  };

  const maxOf: Partial<Record<FieldError, number>> = {
    name: HOMEBREW_SPELL_NAME_MAX,
    description: HOMEBREW_SPELL_DESCRIPTION_MAX,
    higherLevel: HOMEBREW_SPELL_HIGHER_LEVEL_MAX,
    material: HOMEBREW_SPELL_SHORT_TEXT_MAX,
    trigger: HOMEBREW_SPELL_SHORT_TEXT_MAX,
  };
  const message = (field: FieldError) => {
    const max = maxOf[field] ?? 0;
    if (field === 'name') return tForm('errors.name', { max });
    if (field === 'description') return t('errors.text', { max });
    if (field === 'higherLevel') return t('errors.higherLevel', { max });
    if (field === 'trigger') return t('errors.short', { max });
    if (field === 'material') {
      return draft.components.includes('M') ? t('errors.short', { max }) : t('errors.material');
    }
    return t(`errors.${field}`);
  };
  // Not alerts: several at once would all be read. The focus goes to the first field with an error,
  // and each field is described by its own
  const errorText = (field: FieldError) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="text-danger-flare text-caption">
        {message(field)}
      </p>
    ) : null;
  const described = (field: FieldError, hint?: string) =>
    [hint, errors[field] ? `${id}-${field}-error` : undefined].filter(Boolean).join(' ') ||
    undefined;

  const checkbox = (checked: boolean, onChange: (on: boolean) => void, label: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="focus-ring accent-primary size-4 shrink-0"
      />
      {label}
    </label>
  );

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{spell ? t('editTitle') : t('createTitle')}</DialogTitle>
        <DialogDescription>{t('description')}</DialogDescription>
        {spell?.homebrew?.invalid && (
          <p role="alert" className="text-danger-flare text-sm">
            {tHomebrew('invalidEdit')}
          </p>
        )}
      </DialogHeader>
      <form
        ref={formRef}
        className="flex flex-col gap-4"
        noValidate
        onChange={clearAnnouncement}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{tForm('name')}</Label>
          <Input
            id={`${id}-name`}
            value={draft.name}
            maxLength={HOMEBREW_SPELL_NAME_MAX}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={described('name')}
          />
          {errorText('name')}
        </div>

        <div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-level`}>{t('level')}</Label>
              <SelectField
                id={`${id}-level`}
                value={draft.level === null ? '' : String(draft.level)}
                placeholder={t('levelChoose')}
                aria-invalid={!!errors.level}
                aria-describedby={described('level')}
                onValueChange={(value) => set('level', Number(value))}
                options={LEVELS.map((level) => ({
                  value: String(level),
                  label: level === 0 ? tSpells('levelCantrip') : tSpells('level', { level }),
                }))}
              />
              {errorText('level')}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-school`}>{t('school')}</Label>
              <SelectField
                id={`${id}-school`}
                value={draft.school}
                onValueChange={(value) => set('school', value as Draft['school'])}
                options={SPELL_SCHOOLS.map((value) => ({
                  value,
                  label: tData(`schools.${value}`),
                }))}
              />
            </div>
          </div>
          {/* Always there, so a screen reader hears it when the level changes */}
          <div role="status">
            {anyGrowthMisfits(draft.mechanics, draft.level) && (
              <p className="text-danger-flare text-caption mt-1.5">{t('mechanics.misfitNotice')}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-edition`}>{tForm('edition')}</Label>
          <SelectField
            id={`${id}-edition`}
            value={draft.edition}
            onValueChange={(value) => set('edition', value as Draft['edition'])}
            options={EDITIONS.map((value) => ({ value, label: tForm(`editions.${value}`) }))}
            aria-describedby={`${id}-edition-hint`}
          />
          <p id={`${id}-edition-hint`} className="text-muted-foreground text-caption">
            {tForm('editionHint')}
          </p>
        </div>

        <fieldset className="flex flex-col gap-1" aria-describedby={`${id}-classes-hint`}>
          <legend className="text-label text-muted-foreground mb-1">{t('classes')}</legend>
          <div className="grid grid-cols-2 gap-x-3">
            {SPELL_LIST_CLASSES.map((value) => (
              <div key={value}>
                {checkbox(
                  draft.classes.includes(value),
                  (on) => toggleIn('classes', value, on),
                  tData(`classes.${value}`),
                )}
              </div>
            ))}
          </div>
          <p id={`${id}-classes-hint`} className="text-muted-foreground text-caption">
            {t('classesHint')}
          </p>
        </fieldset>

        <fieldset className="border-border flex flex-col gap-3 rounded-lg border p-3">
          <legend className="text-label text-muted-foreground px-1">{t('castingTime')}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <SelectField
              id={`${id}-casting-time`}
              aria-label={t('castingTime')}
              value={draft.castingTime}
              onValueChange={(value) => set('castingTime', value as CastingTime)}
              options={SPELL_CASTING_TIMES.map((value) => ({
                value,
                label: t(`castingUnits.${value}`),
              }))}
            />
            {CASTING_WITH_VALUE.includes(draft.castingTime) && (
              <Input
                aria-label={t('castingValue')}
                value={draft.castingValue}
                inputMode="numeric"
                maxLength={4}
                onChange={(e) => set('castingValue', e.target.value)}
                aria-invalid={!!errors.castingValue}
                aria-describedby={described('castingValue')}
              />
            )}
          </div>
          {errorText('castingValue')}
          {(draft.castingTime === 'reaction' || draft.castingTime === 'bonus_action') && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-trigger`}>{t('trigger')}</Label>
              <Input
                id={`${id}-trigger`}
                value={draft.trigger}
                maxLength={HOMEBREW_SPELL_SHORT_TEXT_MAX}
                onChange={(e) => set('trigger', e.target.value)}
                aria-invalid={!!errors.trigger}
                aria-describedby={described('trigger', `${id}-trigger-hint`)}
              />
              <p id={`${id}-trigger-hint`} className="text-muted-foreground text-caption">
                {t('triggerHint')}
              </p>
              {errorText('trigger')}
            </div>
          )}
          <div className="flex flex-wrap gap-x-6">
            {checkbox(draft.ritual, (on) => set('ritual', on), t('ritual'))}
          </div>
        </fieldset>

        <fieldset className="border-border flex flex-col gap-3 rounded-lg border p-3">
          <legend className="text-label text-muted-foreground px-1">{t('range')}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <SelectField
              id={`${id}-range-unit`}
              aria-label={t('range')}
              value={draft.rangeUnit}
              onValueChange={(value) => set('rangeUnit', value as RangeUnit)}
              options={SPELL_RANGE_UNITS.map((value) => ({
                value,
                label: t(`rangeUnits.${value}`),
              }))}
            />
            {RANGE_WITH_VALUE.includes(draft.rangeUnit) && (
              <Input
                aria-label={t('rangeValue')}
                value={draft.rangeValue}
                inputMode="numeric"
                maxLength={6}
                onChange={(e) => set('rangeValue', e.target.value)}
                aria-invalid={!!errors.rangeValue}
                aria-describedby={described('rangeValue')}
              />
            )}
          </div>
          {errorText('rangeValue')}
        </fieldset>

        <fieldset className="border-border flex flex-col gap-3 rounded-lg border p-3">
          <legend className="text-label text-muted-foreground px-1">{t('duration')}</legend>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <SelectField
              id={`${id}-duration-unit`}
              aria-label={t('duration')}
              value={draft.durationUnit}
              onValueChange={(value) => set('durationUnit', value as DurationUnit)}
              options={SPELL_DURATION_UNITS.map((value) => ({
                value,
                label: t(`durationUnits.${value}`),
              }))}
            />
            {DURATION_WITH_VALUE.includes(draft.durationUnit) && (
              <Input
                aria-label={t('durationValue')}
                value={draft.durationValue}
                inputMode="numeric"
                maxLength={4}
                onChange={(e) => set('durationValue', e.target.value)}
                aria-invalid={!!errors.durationValue}
                aria-describedby={described('durationValue')}
              />
            )}
          </div>
          {errorText('durationValue')}
          {checkbox(draft.concentration, (on) => set('concentration', on), t('concentration'))}
        </fieldset>

        <fieldset className="flex flex-col gap-1">
          <legend className="text-label text-muted-foreground mb-1">{t('components')}</legend>
          <div className="flex flex-wrap gap-x-6">
            {SPELL_COMPONENTS.map((value) => (
              <div key={value}>
                {checkbox(
                  draft.components.includes(value),
                  (on) => toggleIn('components', value, on),
                  tData(`components.${value}`),
                )}
              </div>
            ))}
          </div>
          {draft.components.includes('M') && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-material`}>{t('material')}</Label>
              <Input
                id={`${id}-material`}
                value={draft.material}
                maxLength={HOMEBREW_SPELL_SHORT_TEXT_MAX}
                onChange={(e) => set('material', e.target.value)}
                aria-invalid={!!errors.material}
                aria-describedby={described('material', `${id}-material-hint`)}
              />
              <p id={`${id}-material-hint`} className="text-muted-foreground text-caption">
                {t('materialHint')}
              </p>
            </div>
          )}
          {errorText('material')}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-damage-type`}>{t('damageType')}</Label>
          <SelectField
            id={`${id}-damage-type`}
            value={draft.damageType}
            onValueChange={(value) => set('damageType', value as Draft['damageType'])}
            options={[
              { value: NO_DAMAGE, label: t('damageNone') },
              ...DAMAGE_TYPES.map((value) => ({ value, label: tData(`damageTypes.${value}`) })),
            ]}
            aria-describedby={`${id}-damage-hint`}
          />
          <p id={`${id}-damage-hint`} className="text-muted-foreground text-caption">
            {t('damageHint')}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-description`}>{t('text')}</Label>
          <Textarea
            id={`${id}-description`}
            value={draft.description}
            maxLength={HOMEBREW_SPELL_DESCRIPTION_MAX}
            rows={5}
            onChange={(e) => set('description', e.target.value)}
            aria-invalid={!!errors.description}
            aria-describedby={described('description')}
          />
          {errorText('description')}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-higher`}>{t('higherLevel')}</Label>
          <Textarea
            id={`${id}-higher`}
            value={draft.higherLevel}
            maxLength={HOMEBREW_SPELL_HIGHER_LEVEL_MAX}
            rows={2}
            onChange={(e) => set('higherLevel', e.target.value)}
            aria-invalid={!!errors.higherLevel}
            aria-describedby={described('higherLevel', `${id}-higher-hint`)}
          />
          <p id={`${id}-higher-hint`} className="text-muted-foreground text-caption">
            {t('higherLevelHint')}
          </p>
          {errorText('higherLevel')}
        </div>

        <SpellMechanicsFields
          value={draft.mechanics}
          onChange={(mechanics) => set('mechanics', mechanics)}
          removed={removedMechanics}
          onRemove={(removed) => {
            setRemovedMechanics(removed);
            set('mechanics', null);
          }}
          level={draft.level}
          damageType={draft.damageType === NO_DAMAGE ? '' : draft.damageType}
          problems={submitted && draft.mechanics ? mechanicsProblems(draft.mechanics) : {}}
          lost={spell?.homebrew?.mechanicsLost === true}
        />

        {announcement}
        {serverError && (
          <p className="text-danger-flare text-caption" role="alert">
            {serverError}
          </p>
        )}

        {conflict && (
          <HomebrewConflict
            conflict={conflict}
            changed={
              conflict.kind === 'changed'
                ? [
                    ...new Set(
                      changedFields(
                        comparable(draftOf(spell, '2024')),
                        comparable(draftOf(conflict.latest, '2024')),
                      ).map((field) => fieldLabels[field]),
                    ),
                  ]
                : []
            }
            saving={saving}
            onLoadLatest={loadLatest}
            onKeepMine={submit}
          />
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {tForm('cancel')}
          </Button>
          {/* With a conflict, its own buttons say which version stays */}
          <Button type="submit" disabled={saving || conflict !== null}>
            {spell ? tForm('saveChanges') : t('create')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
