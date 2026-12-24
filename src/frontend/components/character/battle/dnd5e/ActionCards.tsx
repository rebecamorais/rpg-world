'use client';

import { useTranslations } from 'next-intl';

import { RollTile } from '@frontend/components/rolls/RollTile';
import type { PressedDice, Roller } from '@frontend/components/rolls/roll-request';
import { LoadError } from '@frontend/components/shared/LoadError';
import { LoadingState } from '@frontend/components/shared/LoadingState';
import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import AppLink from '@frontend/demo/AppLink';

import type { SheetAction } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';

export type NamedItem = WeaponItem & { name?: string };

/** A damage line as the person rolls it: "1d4+2", and its type. */
export interface DamageLine {
  what: string;
  /** With the sheet's numbers already added; the critical has its dice doubled. */
  text: string;
  criticalText: string;
  type: string;
  /** Its dice, not doubled. */
  dice?: PressedDice[];
  versatile: boolean;
}

/** The name an action has on screen: the one written, or the item and the way it is used. */
export function useActionName() {
  const t = useTranslations('characters.actions');
  return (action: SheetAction, item: NamedItem | null) =>
    action.kind === 'saved'
      ? action.name
      : t('generatedName', { item: item?.name ?? action.itemRef, form: t(`forms.${action.form}`) });
}

interface CardProps {
  action: SheetAction;
  item: NamedItem | null;
  /** What the attack adds to its dice; null without an attack. */
  bonus: number | null;
  damage: DamageLine[];
  roller: Roller;
  critical: boolean;
  onCriticalChange: (critical: boolean) => void;
}

function ActionCard({
  action,
  item,
  bonus,
  damage,
  roller,
  critical,
  onCriticalChange,
}: CardProps) {
  const t = useTranslations('rolls');
  const tActions = useTranslations('characters.actions');
  const tProperties = useTranslations('characters.inventory.properties');
  const tDamage = useTranslations('spellsData.damageTypes');
  const name = useActionName()(action, item);
  const properties = (action.kind === 'generated' ? action.properties : (item?.properties ?? []))
    .map((code) => (tProperties.has(code as never) ? tProperties(code as never) : code))
    .join(', ');
  const types = [...new Set(damage.map(({ type }) => type))]
    .map((type) => (tDamage.has(type as never) ? tDamage(type as never) : type))
    .join(', ');
  const notProficient = action.kind === 'generated' && !action.proficient;
  const attunementBonus = action.kind === 'generated' ? action.attunementBonus : undefined;

  return (
    <li className="border-border bg-card flex flex-col gap-2 rounded-xl border p-3">
      <div>
        <h2 className="text-heading font-sans wrap-anywhere">{name}</h2>
        {(types || properties) && (
          <p className="text-caption text-muted-foreground">
            {[types, properties].filter(Boolean).join(' · ')}
          </p>
        )}
        {notProficient && (
          <p className="text-caption text-warning-flare">{tActions('notProficient')}</p>
        )}
        {attunementBonus !== undefined && (
          <p className="text-caption text-muted-foreground">
            {tActions('attunementBonus', { bonus: attunementBonus })}
          </p>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-2">
        {bonus !== null && (
          <RollTile
            label={t('battle.toHit')}
            value={bonus >= 0 ? `+${bonus}` : `−${-bonus}`}
            press={{
              what: `action:${action.id}:attack`,
              title: t('what.attackOf', { name }),
              actionId: action.id,
            }}
            roller={roller}
            usesMode
          />
        )}
        {damage.map((line) => (
          <RollTile
            key={line.what}
            label={line.versatile ? tActions('damageVersatile') : t('battle.damage')}
            value={critical ? line.criticalText : line.text}
            press={{
              what: line.what,
              title: t('what.damageOf', { name }),
              mode: critical ? 'critical' : 'normal',
              dice: line.dice,
              actionId: action.id,
            }}
            roller={roller}
            highlight={critical}
          />
        ))}
      </div>
      {damage.length > 0 && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-sm">
          <input
            type="checkbox"
            checked={critical}
            onChange={(event) => onCriticalChange(event.target.checked)}
            className="accent-character-flare size-4"
          />
          {t('battle.nextCritical')}
        </label>
      )}
    </li>
  );
}

/**
 * The sheet's attacks, read only (plan of #366, decision 5): what `actionsOnSheet` puts in the
 * Battle, each with its attack and damage. The damage's "critical" is per action: marked by itself
 * after that action's critical hit, and cleared by its next attack.
 */
export function ActionCards({
  ready = true,
  load,
  actions,
  itemOf,
  attackBonusOf,
  damageOf,
  roller,
  critical,
  onCriticalChange,
  inventoryHref,
}: {
  /** The backpack has loaded, so `actions` is the whole list. */
  ready?: boolean;
  load?: { failed: boolean; isFetching: boolean; retry: () => void };
  actions: readonly SheetAction[];
  itemOf: (ref: string | undefined) => NamedItem | null;
  attackBonusOf: (action: SheetAction) => number | null;
  damageOf: (action: SheetAction) => DamageLine[];
  roller: Roller;
  /** The actions whose next damage is critical. */
  critical: ReadonlySet<string>;
  onCriticalChange: (actionId: string, critical: boolean) => void;
  /** Where weapons are equipped, for whoever can edit the sheet: the empty list points there. */
  inventoryHref?: string;
}) {
  const t = useTranslations('rolls.battle');
  // The actions that need no item still roll; the list just isn't the whole one
  const loadError = load?.failed && <LoadError title={t('attacksLoadError')} load={load} />;
  if (actions.length === 0) {
    if (loadError) return loadError;
    if (!ready) return <LoadingState thematic />;
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground text-sm">{t('attacksEmpty')}</p>
        {inventoryHref && (
          <Button asChild variant="outline" className="pointer-coarse:h-11">
            <AppLink href={inventoryHref}>
              <AppIcon name="Backpack" size={16} aria-hidden="true" />
              {t('attacksEmptyLink')}
            </AppLink>
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {loadError}
      <ul className="grid gap-3 xl:grid-cols-2" data-testid="battle-attacks">
        {actions.map((action) => (
          <ActionCard
            key={action.id}
            action={action}
            item={itemOf(action.itemRef)}
            bonus={attackBonusOf(action)}
            damage={damageOf(action)}
            roller={roller}
            critical={critical.has(action.id)}
            onCriticalChange={(value) => onCriticalChange(action.id, value)}
          />
        ))}
      </ul>
    </div>
  );
}

/** After an attack: its damage, one press away, already critical when the hit was. */
export function DamageNext({
  lines,
  title,
  actionId,
  critical,
  roller,
}: {
  lines: readonly DamageLine[];
  title: string;
  actionId: string;
  critical: boolean;
  roller: Roller;
}) {
  const t = useTranslations('rolls.battle');
  const tActions = useTranslations('characters.actions');
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {lines.map((line) => (
        <Button
          key={line.what}
          type="button"
          variant="character"
          className="h-auto min-h-11 flex-1 whitespace-normal"
          onClick={() =>
            roller.roll({
              what: line.what,
              title,
              mode: critical ? 'critical' : 'normal',
              dice: line.dice,
              actionId,
            })
          }
        >
          {critical ? t('rollCriticalDamage') : t('rollDamage')}
          {lines.length > 1 && line.versatile && `, ${tActions('damageVersatile')}`}{' '}
          {critical ? line.criticalText : line.text}
        </Button>
      ))}
    </div>
  );
}
