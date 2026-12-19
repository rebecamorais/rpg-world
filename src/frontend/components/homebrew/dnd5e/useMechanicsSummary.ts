import { useLocale, useTranslations } from 'next-intl';

import type { Spell } from '@frontend/types/spells';

import type { SpellMechanics } from '@shared/systems/dnd5e/content/spell-mechanics.schema';

type Effect = SpellMechanics['effects'][number];
type Projectiles = NonNullable<SpellMechanics['projectiles']>;

/**
 * A spell's mechanics in a few short parts ("Dexterity save: half on a success", "Fire damage: 8d6"), for a
 * summary line. Only what was filled in: nothing for a spell that has just its text, nor for one
 * whose saved data is damaged, where a lost line would pass for the whole spell.
 */
export function useMechanicsSummary(): (spell: Spell) => string[] {
  const t = useTranslations('homebrew.mechanicsSummary');
  const tData = useTranslations('spellsData.damageTypes');
  const tAttributes = useTranslations('attributes');
  const locale = useLocale();

  const grown = (
    text: string,
    scaling: Effect['scaling'] | Projectiles['scaling'],
    level: number,
  ) => {
    if (!scaling) return text;
    const growth =
      scaling.by === 'slot'
        ? t(scaling.every === 2 ? 'perTwoSlots' : 'perSlot', { add: scaling.add, level })
        : t('atLevels', { at5: scaling.at['5'], at11: scaling.at['11'], at17: scaling.at['17'] });
    return `${text} (${growth})`;
  };

  return ({ mechanics, level, homebrew }) => {
    if (!mechanics || homebrew?.invalid) return [];
    const { attack, save, projectiles, effects, repeats, partial } = mechanics;
    return [
      attack && t(`attack.${attack}`),
      save && t(`save.${save.onSuccess}`, { ability: tAttributes(save.ability) }),
      projectiles &&
        grown(t('projectiles', { count: projectiles.count }), projectiles.scaling, level),
      ...effects.map((effect) => {
        const dice = effect.addAbility
          ? t('withAbility', { formula: effect.formula })
          : effect.formula;
        const what =
          effect.kind === 'damage'
            ? t('damage', {
                dice,
                type: tData(effect.damageType),
                // Inside a sentence (pt: "Dano de fogo")
                typeLower: tData(effect.damageType).toLocaleLowerCase(locale),
              })
            : t('healing', { dice });
        return grown(what, effect.scaling, level);
      }),
      repeats && t('repeats'),
      partial && t('partial'),
    ].filter((part): part is string => Boolean(part));
  };
}
