'use client';

import { useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { useCharacterActions, useLoadedCharacter } from '@frontend/context/CharacterContext';
import type { InventoryItem } from '@frontend/hooks/useInventory';
import { characterTheme } from '@frontend/lib/color-utils';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { itemActions } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type {
  ActionDamage,
  GeneratedAction,
} from '@shared/systems/dnd5e/actions/generated-actions';
import type { SavedAction } from '@shared/systems/dnd5e/actions/saved-actions';
import { classesOf } from '@shared/systems/dnd5e/class-levels';
import { toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';

import { ActionDialog, type ActionDraft } from './ActionDialog';
import { useWeaponProficiencies } from './useWeaponProficiencies';

/** What the dialog is editing: a new action, a generated one being adjusted, or a saved one. */
type Editing =
  | { kind: 'new' }
  | { kind: 'adjust'; generated: GeneratedAction; name: string }
  | { kind: 'edit'; action: SavedAction };

/** Saves a whole new list of actions or hidden ids in the sheet's draft (the Save bar sends it). */
export function useActionEdits() {
  const character = useLoadedCharacter();
  const { update } = useCharacterActions();
  const actions = character.actions ?? [];
  const hidden = character.hiddenActions ?? [];
  return {
    actions,
    hidden,
    put: (action: SavedAction) =>
      update({
        actions: actions.some((a) => a.id === action.id)
          ? actions.map((a) => (a.id === action.id ? action : a))
          : [...actions, action],
      }),
    remove: (id: string) => update({ actions: actions.filter((a) => a.id !== id) }),
    setHidden: (id: string, isHidden: boolean) =>
      update({
        hiddenActions: isHidden ? [...hidden, id] : hidden.filter((h) => h !== id),
      }),
  };
}

/** The attack and damage formulas of an action, as the screen shows them. */
function ActionFormulas({
  attack,
  damage,
}: {
  attack?: { formula: string };
  damage?: ActionDamage[];
}) {
  const t = useTranslations('characters.actions');
  const tDamage = useTranslations('spellsData.damageTypes');
  const locale = useLocale();
  const typeOf = (type: string) => (tDamage.has(type as never) ? tDamage(type as never) : type);
  return (
    <dl className="text-muted-foreground text-caption flex flex-wrap gap-x-4 gap-y-0.5">
      {attack && (
        <div className="flex gap-1">
          <dt>{t('attack')}</dt>
          <dd className="text-foreground font-mono">{toLocalized(attack.formula, locale)}</dd>
        </div>
      )}
      {damage?.map((line, index) => (
        <div key={index} className="flex gap-1">
          <dt>{line.versatile ? t('damageVersatile') : t('damage')}</dt>
          <dd className="text-foreground">
            <span className="font-mono">{toLocalized(line.formula, locale)}</span>{' '}
            {typeOf(line.type)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The actions of a weapon in the backpack: the generated ones (one per way of using it, from the
 * item and the sheet), and the ones the person saved for it. Adjusting a generated action saves a
 * copy that takes its place; hiding one keeps it out of the Battle. The changes go into the
 * sheet's draft and are saved with the Save bar.
 */
export function WeaponActions({ entry, item }: { entry: InventoryItem; item: ItemDto }) {
  const t = useTranslations('characters.actions');
  const character = useLoadedCharacter();
  const weaponProficiencies = useWeaponProficiencies();
  const edits = useActionEdits();
  const [editing, setEditing] = useState<Editing | null>(null);

  const { generated, saved } = itemActions(item, {
    saved: edits.actions,
    hidden: edits.hidden,
    attributes: character.attributes,
    weaponProficiencies,
    // The same rule the Battle applies (`battleActions`)
    martialArts: classesOf(character).some(({ classId }) => classId === 'monk')
      ? (character.edition ?? '2014')
      : null,
  });
  const generatedName = (action: GeneratedAction) =>
    t('generatedName', { item: item.name, form: t(`forms.${action.form}`) });

  const initial = (): ActionDraft => {
    if (!editing) return { name: '' };
    if (editing.kind === 'edit') return editing.action;
    const from = editing.kind === 'adjust' ? editing.generated : generated[0];
    const name = editing.kind === 'adjust' ? editing.name : '';
    // The default formula is the starting point, so the person sees what they are changing
    return from
      ? { name, attack: { v: 1, formula: from.attack.formula }, damage: from.damage }
      : { name, attack: { v: 1, formula: '1d20 + PROF + STR' } };
  };

  const save = (draft: ActionDraft) => {
    if (!editing) return;
    const base =
      editing.kind === 'edit'
        ? editing.action
        : {
            id: crypto.randomUUID(),
            itemRef: item.key,
            ...(editing.kind === 'adjust' && { replaces: editing.generated.id }),
          };
    const { attack: _a, damage: _d, ...rest } = base as SavedAction;
    edits.put({ ...rest, ...draft });
  };

  return (
    <section className="flex flex-col gap-2" aria-label={t('title')}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-label text-muted-foreground">{t('title')}</h4>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto h-8 px-3"
          onClick={() => setEditing({ kind: 'new' })}
        >
          <AppIcon name="Plus" aria-hidden="true" />
          {t('new')}
        </Button>
      </div>
      {!entry.equipped && (
        <p className="text-muted-foreground text-caption">{t('notEquippedHint')}</p>
      )}
      <ul className="flex flex-col gap-2">
        {generated.map((action) => {
          const name = generatedName(action);
          const replacedBy = saved.find((s) => s.id === action.replacedBy);
          return (
            <li
              key={action.id}
              className="border-border flex flex-wrap items-start gap-2 rounded-md border p-2"
            >
              <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
                <p className={action.hidden || replacedBy ? 'text-muted-foreground' : ''}>
                  {name}
                  {action.hidden && (
                    <span className="text-caption text-muted-foreground"> · {t('hiddenTag')}</span>
                  )}
                  {replacedBy && (
                    <span className="text-caption text-muted-foreground">
                      {' '}
                      · {t('replacedBy', { name: replacedBy.name })}
                    </span>
                  )}
                </p>
                <ActionFormulas attack={action.attack} damage={action.damage} />
                {!action.proficient && (
                  <p className="text-muted-foreground text-caption">{t('notProficient')}</p>
                )}
                {action.attunementBonus !== undefined && (
                  <p className="text-muted-foreground text-caption">
                    {t('attunementBonus', { bonus: action.attunementBonus })}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1">
                {!replacedBy && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={t('adjustNamed', { name })}
                    onClick={() => setEditing({ kind: 'adjust', generated: action, name })}
                  >
                    <AppIcon name="Pencil" aria-hidden="true" />
                    {t('adjust')}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={action.hidden ? t('showNamed', { name }) : t('hideNamed', { name })}
                  onClick={() => edits.setHidden(action.id, !action.hidden)}
                >
                  <AppIcon name={action.hidden ? 'Eye' : 'EyeOff'} aria-hidden="true" />
                  {action.hidden ? t('show') : t('hide')}
                </Button>
              </div>
            </li>
          );
        })}
        {saved.map((action) => (
          <SavedActionRow
            key={action.id}
            action={action}
            onEdit={() => setEditing({ kind: 'edit', action })}
            onRemove={() => edits.remove(action.id)}
          />
        ))}
      </ul>
      <ActionDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing?.kind === 'new' ? t('newTitle') : t('editTitle')}
        initial={initial()}
        onSave={save}
        style={characterTheme(character.accentColor).style}
      />
    </section>
  );
}

/** A saved action, with Adjust and Delete (in the draft: the Save bar's Discard brings it back). */
export function SavedActionRow({
  action,
  note,
  onEdit,
  onRemove,
}: {
  action: SavedAction;
  note?: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations('characters.actions');
  return (
    <li className="border-border flex flex-wrap items-start gap-2 rounded-md border p-2">
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
        <p className="break-words">{action.name}</p>
        <ActionFormulas attack={action.attack} damage={action.damage} />
        {note && <p className="text-muted-foreground text-caption">{note}</p>}
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('adjustNamed', { name: action.name })}
          onClick={onEdit}
        >
          <AppIcon name="Pencil" aria-hidden="true" />
          {t('adjust')}
        </Button>
        <Button
          type="button"
          variant="destructive-ghost"
          size="sm"
          aria-label={t('removeNamed', { name: action.name })}
          onClick={onRemove}
        >
          <AppIcon name="Trash2" aria-hidden="true" />
          {t('remove')}
        </Button>
      </div>
    </li>
  );
}
