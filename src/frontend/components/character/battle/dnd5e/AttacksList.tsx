'use client';

import { useId } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { SectionCard } from '@frontend/components/ui/section-card';

import type { SheetAction } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { WeaponItem } from '@shared/systems/dnd5e/actions/generated-actions';
import { toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';

import { RollButton } from '../RollButton';
import type { Roller } from '../roll-request';

type NamedItem = WeaponItem & { name?: string };

/** The name an action has on screen: the one written, or the item and the way it is used. */
function useActionName() {
  const t = useTranslations('characters.actions');
  return (action: SheetAction, item: NamedItem | null) =>
    action.kind === 'saved'
      ? action.name
      : t('generatedName', { item: item?.name ?? action.itemRef, form: t(`forms.${action.form}`) });
}

function ActionRow({
  action,
  item,
  bonus,
  roller,
  critical,
  onCriticalChange,
}: {
  action: SheetAction;
  item: NamedItem | null;
  /** What the attack adds to its dice; null without an attack. */
  bonus: number | null;
  roller: Roller;
  critical: boolean;
  onCriticalChange: (critical: boolean) => void;
}) {
  const t = useTranslations('rolls');
  const tActions = useTranslations('characters.actions');
  const tProperties = useTranslations('characters.inventory.properties');
  const tDamage = useTranslations('spellsData.damageTypes');
  const locale = useLocale();
  const criticalId = useId();
  const name = useActionName()(action, item);
  const attackWhat = `action:${action.id}:attack`;
  const properties = (action.kind === 'generated' ? action.properties : (item?.properties ?? []))
    .map((code) => (tProperties.has(code as never) ? tProperties(code as never) : code))
    .join(', ');
  const busy = (what: string) => roller.pending === what;
  const waiting = (what: string) => roller.pending !== null && roller.pending !== what;
  const typeOf = (type: string) => (tDamage.has(type as never) ? tDamage(type as never) : type);

  return (
    <li className="border-border flex flex-col gap-2 rounded-md border p-3">
      <p className="font-medium">{name}</p>
      {properties && (
        <p className="text-caption text-muted-foreground">
          {t('battle.properties', { list: properties })}
        </p>
      )}
      {action.kind === 'generated' && !action.proficient && (
        <p className="text-caption text-muted-foreground">{tActions('notProficient')}</p>
      )}
      {action.attack && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm">
            {t('battle.attack')}{' '}
            {bonus !== null && (
              <span className="font-mono text-base font-bold tabular-nums">
                {bonus >= 0 ? `+${bonus}` : `−${-bonus}`}
              </span>
            )}{' '}
            <span className="text-muted-foreground font-mono">
              {toLocalized(action.attack.formula, locale)}
            </span>
          </span>
          <RollButton
            what={t('what.attackOf', { name })}
            mode={roller.mode}
            party={roller.party}
            busy={busy(attackWhat)}
            disabled={waiting(attackWhat)}
            onRoll={(anchor) =>
              roller.roll({
                what: attackWhat,
                title: t('what.attackOf', { name }),
                anchor,
                actionId: action.id,
              })
            }
          />
        </div>
      )}
      {(action.damage ?? []).map((line, index) => {
        const what = `action:${action.id}:damage:${index}`;
        const title = t('what.damageOf', { name });
        return (
          <div key={index} className="flex items-center justify-between gap-3">
            <span className="text-sm">
              {line.versatile ? tActions('damageVersatile') : t('battle.damage')}{' '}
              <span className="text-muted-foreground">
                <span className="font-mono">{toLocalized(line.formula, locale)}</span>{' '}
                {typeOf(line.type)}
              </span>
            </span>
            <RollButton
              what={title}
              mode={critical ? 'critical' : 'normal'}
              party={roller.party}
              busy={busy(what)}
              disabled={waiting(what)}
              onRoll={(anchor) =>
                roller.roll({
                  what,
                  title,
                  anchor,
                  mode: critical ? 'critical' : 'normal',
                  actionId: action.id,
                })
              }
            />
          </div>
        );
      })}
      {(action.damage ?? []).length > 0 && (
        <label
          htmlFor={criticalId}
          className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-sm"
        >
          <input
            id={criticalId}
            type="checkbox"
            checked={critical}
            onChange={(event) => onCriticalChange(event.target.checked)}
            className="accent-character-flare size-4"
          />
          {t('battle.critical')}
          <span className="text-caption text-muted-foreground">{t('battle.criticalHint')}</span>
        </label>
      )}
    </li>
  );
}

/**
 * The sheet's attacks, read only (plan of #366, decision 5): what `actionsOnSheet` puts in the
 * Battle (each equipped weapon's actions, then the actions without an item), each with its attack
 * and damage buttons. The damage's "critical" is per action: marked by itself after that action's
 * critical hit, and cleared by its next attack. Nothing here edits the sheet.
 */
export function AttacksList({
  actions,
  itemOf,
  attackBonusOf,
  roller,
  critical,
  onCriticalChange,
}: {
  actions: readonly SheetAction[];
  itemOf: (ref: string | undefined) => NamedItem | null;
  attackBonusOf: (action: SheetAction) => number | null;
  roller: Roller;
  /** The actions whose next damage is critical. */
  critical: ReadonlySet<string>;
  onCriticalChange: (actionId: string, critical: boolean) => void;
}) {
  const t = useTranslations('rolls.battle');
  return (
    <SectionCard>
      <SectionCard.Header>
        <SectionCard.Title icon="Swords">{t('attacks')}</SectionCard.Title>
      </SectionCard.Header>
      <SectionCard.Body>
        {actions.length === 0 ? (
          <p className="text-caption text-muted-foreground">{t('attacksEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="battle-attacks">
            {actions.map((action) => (
              <ActionRow
                key={action.id}
                action={action}
                item={itemOf(action.itemRef)}
                bonus={attackBonusOf(action)}
                roller={roller}
                critical={critical.has(action.id)}
                onCriticalChange={(value) => onCriticalChange(action.id, value)}
              />
            ))}
          </ul>
        )}
      </SectionCard.Body>
    </SectionCard>
  );
}
