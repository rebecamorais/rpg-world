import { useCallback } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { useItems } from '@frontend/hooks/useItems';
import { REVEALED } from '@frontend/lib/rolls/roll-history';

import { parseGeneratedActionId } from '@shared/systems/dnd5e/actions/action-ids';
import { toLocalized } from '@shared/systems/dnd5e/dice/tag-aliases';

const ACTION = /^action:(.+):(attack|damage:\d+|healing)$/;
/** A spell roll: its key, then the attack, or a damage or healing line at a slot level. */
const SPELL = /^(.+):(?:(attack)|(damage|healing):\d+:(\d+))$/;

/** What a roll's `what` and action fields say, as the screen names them. */
export interface LabelSource {
  what: string;
  label?: string;
  itemRef?: string;
}

/**
 * Names a roll for people (plan of #366, decision 5): "Stealth", "Dexterity save", "Attack: Dagger
 * (melee)". A generated action is named by its item, in the screen's language; a saved one by the
 * name its owner wrote (the server's `label`); with neither, only "Attack" or "Damage".
 */
export function useRollLabel() {
  const t = useTranslations('rolls.what');
  const tSkills = useTranslations('skills');
  const tAttributes = useTranslations('attributes');
  const tActions = useTranslations('characters.actions');
  const locale = useLocale();
  const items = useItems();

  return useCallback(
    (
      { what, label, itemRef }: LabelSource,
      /** The character's own items, named by the backpack (the demo has no catalog). */
      own?: (ref: string) => { name: string } | null,
      /** The character's own spells, named in the screen's language. */
      spellName?: (key: string) => string | null,
    ): string => {
      if (what === 'initiative') return t('initiative');
      if (what === REVEALED) return t('revealed');
      const [kind, rest] = [what.slice(0, what.indexOf(':')), what.slice(what.indexOf(':') + 1)];
      if (kind === 'save' || kind === 'check') {
        return t(kind, { ability: tAttributes(rest as 'STR') });
      }
      if (kind === 'skill') return tSkills(rest.toUpperCase().replaceAll('-', '_') as 'STEALTH');
      if (kind === 'free') return t('free', { formula: toLocalized(rest, locale) });
      if (kind === 'spell') {
        const spell = SPELL.exec(rest);
        if (!spell) return what;
        const [, key, attack, line, slot] = spell;
        // The sheet's own list names it in this language; others get the name the server sent
        const name = spellName?.(key) ?? label;
        if (attack) return name ? t('spellAttackOf', { name }) : t('spellAttack');
        const named =
          name && Number(slot) > 0 ? t('spellAtLevel', { name, level: Number(slot) }) : name;
        const part = line === 'healing' ? 'healing' : 'damage';
        return named ? t(`${part}Of`, { name: named }) : t(part);
      }

      const action = ACTION.exec(what);
      if (!action) return what;
      const part =
        action[2] === 'attack' ? 'attack' : action[2] === 'healing' ? 'healing' : 'damage';
      const generated = parseGeneratedActionId(action[1]);
      const itemName = (ref: string | undefined) =>
        ref ? (own?.(ref)?.name ?? items.byKey.get(ref)?.name ?? null) : null;
      if (generated) {
        const name = itemName(generated.itemRef);
        if (!name) return t(part);
        const full = tActions('generatedName', {
          item: name,
          form: tActions(`forms.${generated.form}`),
        });
        return t(`${part}Of`, { name: full });
      }
      const name = label ?? itemName(itemRef);
      return name ? t(`${part}Of`, { name }) : t(part);
    },
    [t, tSkills, tAttributes, tActions, locale, items.byKey],
  );
}
