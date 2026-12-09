'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { cn } from '@frontend/lib/utils';

import type { RollMode } from '@shared/dice/roll';

/**
 * One die button (plan of #366, decision 13): a 44 px target apart from the name and the value,
 * named "Roll <what>", plus the mode and the party when they are not the defaults. While the route
 * answers it is busy and does not fire again.
 */
export function RollButton({
  what,
  mode = 'normal',
  party,
  busy = false,
  disabled = false,
  onRoll,
  className,
}: {
  /** What is rolled, as the screen names it ("Stealth"). */
  what: string;
  mode?: RollMode;
  /** The party the roll goes to; null or absent for only me. */
  party?: string | null;
  busy?: boolean;
  disabled?: boolean;
  onRoll: (button: HTMLButtonElement) => void;
  className?: string;
}) {
  const t = useTranslations('rolls.battle');
  const label = [
    t('roll', { what }),
    mode !== 'normal' && t(`withMode.${mode}`),
    party && t('forParty', { name: party }),
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={label}
      title={label}
      aria-busy={busy || undefined}
      disabled={disabled}
      className={cn('size-11 shrink-0', className)}
      onClick={(event) => {
        if (busy) return;
        onRoll(event.currentTarget);
      }}
    >
      <AppIcon
        name={busy ? 'Loader2' : 'Dices'}
        className={cn(busy && 'motion-safe:animate-spin')}
        aria-hidden="true"
      />
    </Button>
  );
}
