'use client';

import { useTranslations } from 'next-intl';

import { usePactSlots } from './usePactSlots';

/** Above the spellbook: how many pact slots are left, and the level they cast every spell at. */
export function PactSlotsLine() {
  const t = useTranslations('magicSystem');
  const { pact } = usePactSlots();
  if (!pact?.separate) return null;
  return (
    <p className="text-muted-foreground mb-4 text-sm">
      {t('pactContext', {
        available: pact.max - pact.used,
        max: pact.max,
        level: pact.spellLevel,
      })}
    </p>
  );
}
