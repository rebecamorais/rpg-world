'use client';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';

import type { ArmorId } from '@shared/systems/dnd5e/armor-bases';
import type { Edition } from '@shared/systems/dnd5e/content/editions';

/**
 * What the sheet's edition says happens with an equipped armor or shield the character isn't trained
 * with. Only a warning, except for the 2024 shield, which then adds nothing (SRD 5.2.1 p. 92): that
 * one the calculation already does.
 */
export function UntrainedArmorWarning({
  name,
  type,
  edition,
}: {
  name: string;
  type: ArmorId;
  edition: Edition | undefined;
}) {
  const t = useTranslations('armorClass.untrained');
  const rule =
    edition !== '2024' ? 'proficiency2014' : type === 'shield' ? 'shield2024' : 'armor2024';

  return (
    <p className="flex items-start gap-2 text-sm">
      <AppIcon
        name="TriangleAlert"
        size={16}
        className="text-warning-flare mt-0.5 shrink-0"
        aria-hidden="true"
      />
      <span className="min-w-0">{t(rule, { item: name })}</span>
    </p>
  );
}
