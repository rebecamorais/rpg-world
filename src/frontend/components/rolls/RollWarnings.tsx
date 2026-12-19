'use client';

import { useTranslations } from 'next-intl';

import { useConditions } from '@frontend/hooks/useConditions';

export interface ShownWarning {
  code: string;
  [detail: string]: unknown;
}

const KNOWN = new Set([
  'condition-not-applied',
  'weapon-not-proficient',
  'weapon-property-not-applied',
  'weapon-bonus-not-applied',
  'crit-range-not-applied',
  'remarkable-athlete-advantage',
  'jack-of-all-trades-initiative',
  'remarkable-athlete-initiative',
  'spell-not-prepared',
]);

/** The "not applied" warnings of a roll, each by its code (rolls design, section 8). */
export function RollWarnings({ warnings }: { warnings: readonly ShownWarning[] }) {
  const t = useTranslations('rolls');
  const tProperties = useTranslations('characters.inventory.properties');
  const tConditions = useTranslations('conditions');
  const conditions = useConditions();

  const text = (warning: ShownWarning): string => {
    const code = KNOWN.has(warning.code) ? warning.code : 'other';
    switch (code) {
      case 'condition-not-applied': {
        const key = String(warning.condition);
        const name = conditions.byKey.get(key)?.name ?? key.split(':').pop() ?? key;
        const level = typeof warning.level === 'number' ? warning.level : null;
        const effect = String(warning.effect);
        return t('warnings.condition-not-applied', {
          condition: level ? `${name} (${tConditions('level', { level })})` : name,
          effect: t.has(`effects.${effect}` as never)
            ? t(`effects.${effect}` as 'effects.penalty', { value: Number(warning.value ?? 0) })
            : effect,
        });
      }
      case 'weapon-property-not-applied': {
        const property = String(warning.property);
        return t('warnings.weapon-property-not-applied', {
          property: tProperties.has(property as never) ? tProperties(property as never) : property,
        });
      }
      case 'weapon-bonus-not-applied':
        return t('warnings.weapon-bonus-not-applied', { bonus: Number(warning.bonus) });
      case 'crit-range-not-applied':
        return t('warnings.crit-range-not-applied', { from: Number(warning.from) });
      default:
        return t(`warnings.${code}` as never);
    }
  };

  if (warnings.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-label text-warning-flare">{t('result.warnings')}</h3>
      <ul className="text-caption flex list-disc flex-col gap-1 pl-4">
        {warnings.map((warning, index) => (
          <li key={index}>{text(warning)}</li>
        ))}
      </ul>
    </section>
  );
}
