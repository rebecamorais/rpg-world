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

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import {
  WEAPON_KINDS,
  type WeaponKind,
  assumedWeaponKind,
  weaponKindIsGuess,
} from '@shared/systems/dnd5e/actions/weapon-bases';
import { DAMAGE_TYPES } from '@shared/systems/dnd5e/content/creature.schema';
import { EDITIONS } from '@shared/systems/dnd5e/content/editions';
import {
  HOMEBREW_ARMOR_TYPES,
  HOMEBREW_ITEM_CATEGORIES,
  HOMEBREW_ITEM_DESCRIPTION_MAX,
  HOMEBREW_ITEM_NAME_MAX,
  type HomebrewItemInput,
  WEAPON_CATEGORIES,
  WEAPON_PROPERTIES,
  homebrewItemInputSchema,
  isArmorCategory,
  weaponPropertyConflicts,
} from '@shared/systems/dnd5e/homebrew/homebrew-item';

import { HomebrewConflict } from '../HomebrewConflict';
import { changedFields } from '../homebrew-form';
import { useFormErrors } from '../useFormErrors';
import type { EditConflict } from '../useHomebrewEditor';

type Category = (typeof HOMEBREW_ITEM_CATEGORIES)[number];
type Property = (typeof WEAPON_PROPERTIES)[number];

/** The form's fields, as typed: text until it is saved. */
interface Draft {
  name: string;
  edition: (typeof EDITIONS)[number];
  category: Category;
  description: string;
  weight: string;
  weaponCategory: (typeof WEAPON_CATEGORIES)[number];
  /** null: a saved weapon that doesn't say it, until the person chooses; the form says what it assumes. */
  weaponKind: WeaponKind | null;
  dice: string;
  damageType: (typeof DAMAGE_TYPES)[number];
  versatile: string;
  properties: Property[];
  range: string;
  /** null: a damaged armor whose category can't be read; the person chooses. */
  armorType: (typeof HOMEBREW_ARMOR_TYPES)[number] | null;
  armorAc: string;
  strength: string;
  stealthDisadvantage: boolean;
  shieldBonus: string;
  /** An armor's or a shield's. */
  magicBonus: string;
}

const EMPTY: Draft = {
  name: '',
  edition: '2024',
  category: 'weapon',
  description: '',
  weight: '',
  weaponCategory: 'simple',
  weaponKind: 'melee',
  dice: '1d6',
  damageType: 'slashing',
  versatile: '',
  properties: [],
  range: '',
  armorType: 'light',
  armorAc: '11',
  strength: '',
  stealthDisadvantage: false,
  shieldBonus: '2',
  magicBonus: '',
};

const textOf = (value: number | null | undefined) => (value == null ? '' : String(value));

function draftOf(item: ItemDto | null, edition: Draft['edition']): Draft {
  if (!item) return { ...EMPTY, edition };
  return {
    ...EMPTY,
    name: item.name,
    edition: item.edition,
    category: HOMEBREW_ITEM_CATEGORIES.find((value) => value === item.category) ?? 'gear',
    description: item.description ?? '',
    weight: textOf(item.weight),
    weaponCategory: item.weaponCategory ?? 'simple',
    // Only a weapon has an assumed kind: gear turned into a weapon starts as a new one does
    weaponKind: item.weaponKind ?? (item.category === 'weapon' ? null : EMPTY.weaponKind),
    dice: item.damage?.dice ?? EMPTY.dice,
    damageType: (item.damage?.type as Draft['damageType']) ?? EMPTY.damageType,
    versatile: item.versatile ?? '',
    properties: item.properties.filter((code): code is Property =>
      (WEAPON_PROPERTIES as readonly string[]).includes(code),
    ),
    range: item.range ?? '',
    // A number that can't be read stays empty: the form never offers a made up one as the saved one
    ...(item.category === 'armor' && {
      armorType: HOMEBREW_ARMOR_TYPES.find((type) => type === item.armorType) ?? null,
      armorAc: textOf(item.ac),
      strength: textOf(item.strength),
      stealthDisadvantage: item.stealthDisadvantage,
    }),
    ...(item.category === 'shield' && { shieldBonus: textOf(item.ac) }),
    magicBonus: textOf(item.acBonus?.value),
  };
}

/** The kind the form shows and saves: the chosen one, or what the app assumes without it. */
const kindOf = (draft: Draft) => draft.weaponKind ?? assumedWeaponKind(draft.properties);

/** "1D8", "2 d6" and "80 / 320" are how people write them too. */
const compact = (text: string) => text.replace(/\s/g, '').toLowerCase();

/** What the server gets: only the fields that apply, the empty ones left out. */
function inputOf(draft: Draft): unknown {
  const has = (code: Property) => draft.properties.includes(code);
  const numberOf = (text: string) =>
    text.trim() === '' ? undefined : Number(text.replace(',', '.'));
  const weight = numberOf(draft.weight);
  const strength = numberOf(draft.strength);
  const magicBonus = numberOf(draft.magicBonus);
  return {
    name: draft.name,
    edition: draft.edition,
    category: draft.category,
    ...(draft.description.trim() && { description: draft.description }),
    ...(weight !== undefined && { weight }),
    ...(draft.category === 'weapon' && {
      weapon: {
        weaponCategory: draft.weaponCategory,
        weaponKind: kindOf(draft),
        damage: { dice: compact(draft.dice), type: draft.damageType },
        properties: draft.properties,
        ...(has('V') && { versatile: compact(draft.versatile) }),
        ...((has('A') || has('T')) && { range: compact(draft.range) }),
      },
    }),
    ...(draft.category === 'armor' && {
      armor: {
        type: draft.armorType,
        ac: numberOf(draft.armorAc),
        ...(magicBonus !== undefined && { magicBonus }),
        ...(strength !== undefined && { strength }),
        ...(draft.stealthDisadvantage && { stealthDisadvantage: true }),
      },
    }),
    ...(draft.category === 'shield' && {
      shield: {
        bonus: numberOf(draft.shieldBonus),
        ...(magicBonus !== undefined && { magicBonus }),
      },
    }),
  };
}

const FIELD_ERRORS = {
  name: 'name',
  weight: 'weight',
  description: 'description',
  'weapon.damage.dice': 'dice',
  'weapon.properties': 'properties',
  'weapon.versatile': 'versatile',
  'weapon.range': 'range',
  'armor.type': 'armorType',
  'armor.ac': 'armorAc',
  'armor.strength': 'strength',
  'armor.magicBonus': 'magicBonus',
  'shield.bonus': 'shieldBonus',
  'shield.magicBonus': 'magicBonus',
} as const;

type FieldError = (typeof FIELD_ERRORS)[keyof typeof FIELD_ERRORS];

/** The first problem of each field, by the schema's path, in the form's words. */
function errorsOf(input: unknown): Partial<Record<FieldError, true>> {
  const result = homebrewItemInputSchema.safeParse(input);
  if (result.success) return {};
  const errors: Partial<Record<FieldError, true>> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join('.');
    const field = Object.entries(FIELD_ERRORS).find(
      ([prefix]) => path === prefix || path.startsWith(`${prefix}.`),
    )?.[1];
    if (field) errors[field] = true;
  }
  return errors;
}

interface Props {
  /** The item being edited, or null to create one. */
  item: ItemDto | null;
  /** The edition a new item starts on. */
  defaultEdition?: Draft['edition'];
  saving: boolean;
  /** A server error already in the person's words (the name is taken, the limit). */
  serverError: string | null;
  /** The edit was refused because the entry changed or was deleted meanwhile. */
  conflict?: EditConflict<ItemDto> | null;
  onLoadLatest?: (latest: ItemDto) => void;
  onSave: (input: HomebrewItemInput) => void;
  onCancel: () => void;
  /** Whether something typed isn't saved yet, so the dialog can ask before closing. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** The rules a set of properties breaks, as the description of the fields that can fix them. */
function ConflictTexts({
  id,
  conflicts,
}: {
  id: string;
  conflicts: ReturnType<typeof weaponPropertyConflicts>;
}) {
  const t = useTranslations('homebrew.form.propertyConflicts');
  return (
    <div id={id} className="text-danger-flare text-caption flex flex-col gap-1">
      {conflicts.map((conflict) => (
        <p key={conflict.id}>{t(conflict.id)}</p>
      ))}
    </div>
  );
}

/**
 * Create or edit a homebrew weapon, armor or item: a short form that shows only the fields of the
 * chosen type.
 */
export function HomebrewItemDialog({
  item,
  defaultEdition = '2024',
  saving,
  serverError,
  conflict = null,
  onLoadLatest,
  onSave,
  onCancel,
  onDirtyChange,
}: Props) {
  const t = useTranslations('homebrew.form');
  const tProperties = useTranslations('characters.inventory.properties');
  const tDamage = useTranslations('spellsData.damageTypes');
  const tHomebrew = useTranslations('homebrew');
  const tWeapons = useTranslations('proficiencies.weapons');
  const id = useId();
  const [draft, setDraft] = useState<Draft>(() => draftOf(item, defaultEdition));
  const [submitted, setSubmitted] = useState(false);
  const dirty = changedFields(draftOf(item, defaultEdition), draft).length > 0;
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const toggle = (code: Property, on: boolean) =>
    set(
      'properties',
      on ? [...draft.properties, code] : draft.properties.filter((p) => p !== code),
    );

  const input = inputOf(draft);
  const errors = submitted ? errorsOf(input) : {};
  const weapon = draft.category === 'weapon';
  const armor = draft.category === 'armor';
  // A saved armor or shield only turns into the other (the server's rule: a tab from before armor
  // existed shows one as gear, and saving it as that would lose its numbers)
  const categories = HOMEBREW_ITEM_CATEGORIES.filter(
    (value) => !item || !isArmorCategory(item.category) || isArmorCategory(value),
  );
  const needsRange = draft.properties.includes('A') || draft.properties.includes('T');

  const { formRef, showErrors, announcement, clearAnnouncement } = useFormErrors();
  const submit = () => {
    const result = homebrewItemInputSchema.safeParse(input);
    if (result.success) onSave(result.data);
    else showErrors(() => setSubmitted(true));
  };
  const loadLatest = (latest: ItemDto) => {
    setDraft(draftOf(latest, defaultEdition));
    setSubmitted(false);
    onLoadLatest?.(latest);
    // The button that was pressed goes away with the choice: back to the form's start
    formRef.current?.querySelector('input')?.focus();
  };

  const weaponKind = kindOf(draft);
  const conflicts = errors.properties
    ? weaponPropertyConflicts({ properties: draft.properties, weaponKind })
    : [];
  // Wrong for this kind of weapon: said by the kind, where the other one may be the way out
  const kindConflicts = conflicts.filter((conflict) => 'kind' in conflict);
  const propertyConflicts = conflicts.filter((conflict) => !('kind' in conflict));
  const errorIdOf = (code: Property) => {
    const breaks = ({ codes }: { codes: readonly string[] }) => codes.includes(code);
    const ids = [
      kindConflicts.some(breaks) && `${id}-weapon-kind-error`,
      propertyConflicts.some(breaks) && `${id}-properties-error`,
    ].filter(Boolean);
    return ids.length > 0 ? ids.join(' ') : undefined;
  };
  const fieldLabels: Record<keyof Draft, string> = {
    name: t('name'),
    edition: t('edition'),
    category: t('category'),
    description: t('notes'),
    weight: t('weight'),
    weaponCategory: t('weaponCategory'),
    weaponKind: t('weaponKind'),
    dice: t('damage'),
    damageType: t('damageType'),
    versatile: t('versatile'),
    properties: t('properties'),
    range: t('range'),
    armorType: t('armorType'),
    armorAc: t('armorAc'),
    strength: t('strength'),
    stealthDisadvantage: t('stealthDisadvantage'),
    shieldBonus: t('shieldBonus'),
    magicBonus: t('magicBonus'),
  };

  // Not alerts: several at once would all be read. The focus goes to the first field with an error,
  // and each field is described by its own
  const errorText = (field: Exclude<FieldError, 'properties'>) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="text-danger-flare text-caption">
        {t(`errors.${field}`, {
          max: field === 'name' ? HOMEBREW_ITEM_NAME_MAX : HOMEBREW_ITEM_DESCRIPTION_MAX,
        })}
      </p>
    ) : null;
  const described = (field: FieldError, hint?: string) =>
    [hint, errors[field] ? `${id}-${field}-error` : undefined].filter(Boolean).join(' ') ||
    undefined;

  /** A short whole number with its hint and error, for the armor and shield parts. */
  const numberField = (
    field: 'armorAc' | 'strength' | 'shieldBonus' | 'magicBonus',
    { prefix }: { prefix?: string } = {},
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-${field}`}>{fieldLabels[field]}</Label>
      <div className="flex items-center gap-1.5">
        {prefix && (
          <span aria-hidden="true" className="text-muted-foreground font-mono">
            {prefix}
          </span>
        )}
        <Input
          id={`${id}-${field}`}
          value={draft[field]}
          maxLength={2}
          inputMode="numeric"
          onChange={(e) => set(field, e.target.value)}
          className="font-mono"
          aria-invalid={!!errors[field]}
          aria-describedby={described(field, `${id}-${field}-hint`)}
        />
      </div>
      <p id={`${id}-${field}-hint`} className="text-muted-foreground text-caption">
        {t(`${field}Hint`)}
      </p>
      {errorText(field)}
    </div>
  );

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{item ? t('editTitle') : t('createTitle')}</DialogTitle>
        <DialogDescription>{t('description')}</DialogDescription>
        {item?.homebrew?.invalid && (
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
          <Label htmlFor={`${id}-name`}>{t('name')}</Label>
          <Input
            id={`${id}-name`}
            value={draft.name}
            maxLength={HOMEBREW_ITEM_NAME_MAX}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={described('name')}
          />
          {errorText('name')}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-category`}>{t('category')}</Label>
            <SelectField
              id={`${id}-category`}
              value={draft.category}
              onValueChange={(value) => set('category', value as Category)}
              options={categories.map((value) => ({
                value,
                label: t(`categories.${value}`),
              }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-edition`}>{t('edition')}</Label>
            <SelectField
              id={`${id}-edition`}
              value={draft.edition}
              onValueChange={(value) => set('edition', value as Draft['edition'])}
              options={EDITIONS.map((value) => ({ value, label: t(`editions.${value}`) }))}
              aria-describedby={`${id}-edition-hint`}
            />
            <p id={`${id}-edition-hint`} className="text-muted-foreground text-caption">
              {t('editionHint')}
            </p>
          </div>
        </div>

        {weapon && (
          <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-3">
            <legend className="text-label text-muted-foreground px-1">{t('weapon')}</legend>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-weapon-category`}>{t('weaponCategory')}</Label>
              <SelectField
                id={`${id}-weapon-category`}
                value={draft.weaponCategory}
                onValueChange={(value) => set('weaponCategory', value as Draft['weaponCategory'])}
                options={WEAPON_CATEGORIES.map((value) => ({ value, label: tWeapons(value) }))}
                aria-describedby={`${id}-weapon-category-hint`}
              />
              <p id={`${id}-weapon-category-hint`} className="text-muted-foreground text-caption">
                {t('weaponCategoryHint')}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-weapon-kind`}>{t('weaponKind')}</Label>
              <SelectField
                id={`${id}-weapon-kind`}
                value={weaponKind}
                onValueChange={(value) => set('weaponKind', value as WeaponKind)}
                options={WEAPON_KINDS.map((value) => ({ value, label: t(`weaponKinds.${value}`) }))}
                aria-invalid={kindConflicts.length > 0 || undefined}
                aria-describedby={[
                  `${id}-weapon-kind-hint`,
                  kindConflicts.length > 0 && `${id}-weapon-kind-error`,
                ]
                  .filter(Boolean)
                  .join(' ')}
              />
              <p id={`${id}-weapon-kind-hint`} className="text-muted-foreground text-caption">
                {draft.weaponKind === null
                  ? t(
                      weaponKindIsGuess(draft.properties) ? 'weaponKindGuess' : 'weaponKindAssumed',
                      {
                        kind: t(`weaponKinds.${weaponKind}`),
                      },
                    )
                  : t('weaponKindHint')}
              </p>
              {kindConflicts.length > 0 && (
                <ConflictTexts id={`${id}-weapon-kind-error`} conflicts={kindConflicts} />
              )}
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-dice`}>{t('damage')}</Label>
                <Input
                  id={`${id}-dice`}
                  value={draft.dice}
                  maxLength={6}
                  onChange={(e) => set('dice', e.target.value)}
                  placeholder="1d8"
                  className="font-mono"
                  aria-invalid={!!errors.dice}
                  aria-describedby={described('dice', `${id}-dice-hint`)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-damage-type`}>{t('damageType')}</Label>
                <SelectField
                  id={`${id}-damage-type`}
                  value={draft.damageType}
                  onValueChange={(value) => set('damageType', value as Draft['damageType'])}
                  options={DAMAGE_TYPES.map((value) => ({ value, label: tDamage(value) }))}
                />
              </div>
            </div>
            <p id={`${id}-dice-hint`} className="text-muted-foreground text-caption -mt-2">
              {t('diceHint')}
            </p>
            {errorText('dice')}

            <fieldset className="flex flex-col gap-1">
              <legend className="text-label text-muted-foreground mb-1">{t('properties')}</legend>
              <div className="grid grid-cols-2 gap-x-3">
                {WEAPON_PROPERTIES.map((code) => (
                  <label
                    key={code}
                    className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={draft.properties.includes(code)}
                      onChange={(e) => toggle(code, e.target.checked)}
                      aria-invalid={errorIdOf(code) !== undefined || undefined}
                      aria-describedby={errorIdOf(code)}
                      className="focus-ring accent-primary size-4 shrink-0"
                    />
                    {tProperties(code)}
                  </label>
                ))}
              </div>
              {propertyConflicts.length > 0 && (
                <ConflictTexts id={`${id}-properties-error`} conflicts={propertyConflicts} />
              )}
            </fieldset>

            {draft.properties.includes('V') && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-versatile`}>{t('versatile')}</Label>
                <Input
                  id={`${id}-versatile`}
                  value={draft.versatile}
                  maxLength={6}
                  onChange={(e) => set('versatile', e.target.value)}
                  placeholder="1d10"
                  className="font-mono"
                  aria-invalid={!!errors.versatile}
                  aria-describedby={described('versatile')}
                />
                {errorText('versatile')}
              </div>
            )}
            {needsRange && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-range`}>{t('range')}</Label>
                <Input
                  id={`${id}-range`}
                  value={draft.range}
                  maxLength={9}
                  onChange={(e) => set('range', e.target.value)}
                  placeholder="80/320"
                  className="font-mono"
                  inputMode="numeric"
                  aria-invalid={!!errors.range}
                  aria-describedby={described('range', `${id}-range-hint`)}
                />
                <p id={`${id}-range-hint`} className="text-muted-foreground text-caption">
                  {t('rangeHint')}
                </p>
                {errorText('range')}
              </div>
            )}
          </fieldset>
        )}

        {armor && (
          <fieldset className="border-border flex flex-col gap-4 rounded-lg border p-3">
            <legend className="text-label text-muted-foreground px-1">
              {t('categories.armor')}
            </legend>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-armorType`}>{t('armorType')}</Label>
              <SelectField
                id={`${id}-armorType`}
                value={draft.armorType ?? ''}
                onValueChange={(value) => set('armorType', value as Draft['armorType'])}
                options={HOMEBREW_ARMOR_TYPES.map((value) => ({
                  value,
                  label: t(`armorTypes.${value}`),
                }))}
                placeholder={t('armorTypeChoose')}
                aria-invalid={!!errors.armorType}
                aria-describedby={described('armorType', `${id}-armorType-hint`)}
              />
              <p id={`${id}-armorType-hint`} className="text-muted-foreground text-caption">
                {t('armorTypeHint')}
              </p>
              {errorText('armorType')}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              {numberField('armorAc')}
              {numberField('magicBonus', { prefix: '+' })}
            </div>
            {numberField('strength')}
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={draft.stealthDisadvantage}
                onChange={(e) => set('stealthDisadvantage', e.target.checked)}
                className="focus-ring accent-primary size-4 shrink-0"
              />
              {t('stealthDisadvantage')}
            </label>
          </fieldset>
        )}

        {draft.category === 'shield' && (
          <fieldset className="border-border rounded-lg border p-3">
            <legend className="text-label text-muted-foreground px-1">
              {t('categories.shield')}
            </legend>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              {numberField('shieldBonus', { prefix: '+' })}
              {numberField('magicBonus', { prefix: '+' })}
            </div>
          </fieldset>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-weight`}>{t('weight')}</Label>
          <Input
            id={`${id}-weight`}
            value={draft.weight}
            inputMode="decimal"
            maxLength={8}
            onChange={(e) => set('weight', e.target.value)}
            className="w-32"
            aria-invalid={!!errors.weight}
            aria-describedby={described('weight')}
          />
          {errorText('weight')}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-description`}>{t('notes')}</Label>
          <Textarea
            id={`${id}-description`}
            value={draft.description}
            maxLength={HOMEBREW_ITEM_DESCRIPTION_MAX}
            rows={3}
            onChange={(e) => set('description', e.target.value)}
            aria-invalid={!!errors.description}
            aria-describedby={described('description')}
          />
          {errorText('description')}
        </div>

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
                ? changedFields(
                    draftOf(item, defaultEdition),
                    draftOf(conflict.latest, defaultEdition),
                  ).map((field) => fieldLabels[field])
                : []
            }
            saving={saving}
            onLoadLatest={loadLatest}
            onKeepMine={submit}
          />
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('cancel')}
          </Button>
          {/* With a conflict, its own buttons say which version stays */}
          <Button type="submit" disabled={saving || conflict !== null}>
            {item ? t('saveChanges') : t('create')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
