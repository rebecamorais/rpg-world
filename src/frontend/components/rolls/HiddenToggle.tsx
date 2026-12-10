'use client';

import { useTranslations } from 'next-intl';

/** The GM's choice, before rolling, of keeping the next rolls to themselves. */
export function HiddenToggle({
  hidden,
  onChange,
}: {
  hidden: boolean;
  onChange: (hidden: boolean) => void;
}) {
  const t = useTranslations('rolls.hidden');
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-sm">
      <input
        type="checkbox"
        checked={hidden}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-character-flare size-4"
      />
      <span>
        <span className="font-semibold">{t('toggle')}</span>{' '}
        <span className="text-muted-foreground">{t('hint')}</span>
      </span>
    </label>
  );
}
