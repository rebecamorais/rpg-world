'use client';

import * as React from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { Card } from '@frontend/components/ui/card';
import { HealthBar } from '@frontend/components/ui/health-bar';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import { cn } from '@frontend/lib/utils';

import { ResourceCardHeader } from '../ResourceCardHeader';

export interface HealthPointsCardProps extends React.ComponentProps<'div'> {
  currentHp: number;
  maxHp: number;
  /** The most "+" heals to, when it isn't `maxHp` (a raised max not saved yet). */
  hpCeiling?: number;
  tempHp: number;
  onHpChange: (field: 'hpCurrent' | 'hpMax' | 'hpTemp', value: number) => void;
  /** Shown in the top-right corner, e.g. the settings button. */
  action?: React.ReactNode;
  /** Shown under the bar, e.g. "Adjust HP". */
  footer?: React.ReactNode;
}

/** hp_* columns are smallint. */
const SMALLINT_MAX = 32_767;

const HealthHeader = ({ action }: { action?: React.ReactNode }) => {
  const t = useTranslations('combatStats');
  return (
    <ResourceCardHeader
      icon="Heart"
      iconClassName="text-danger-flare"
      title={t('hitPointsShort')}
      hint={t('hitPointsHint')}
      action={action}
    />
  );
};

interface HealthValuesProps {
  currentHp: number;
  maxHp: number;
  hpCeiling: number;
  tempHp: number;
  onHpChange: (field: 'hpCurrent' | 'hpMax' | 'hpTemp', value: number) => void;
}

const HealthValues = ({ currentHp, maxHp, hpCeiling, tempHp, onHpChange }: HealthValuesProps) => {
  const t = useTranslations('combatStats');
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4">
      {/* Tighter in a narrow card (320px phone, side panel), so the card's overflow never cuts
          the − or the + off */}
      <div className="flex items-center justify-center gap-1 @[16rem]:gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label={t('loseHp')}
          onClick={() => onHpChange('hpCurrent', Math.max(0, currentHp - 1))}
          disabled={currentHp <= 0}
          className="h-9 w-9 rounded-full pointer-coarse:size-11"
        >
          <AppIcon name="Minus" size={16} />
        </Button>
        <div className="flex items-baseline gap-1">
          <NumberInput
            ghost
            aria-label={t('hitPoints')}
            // Where the rest checklist's "go" lands, rather than the settings gear above it
            data-rest-focus
            value={currentHp}
            min={0}
            max={SMALLINT_MAX}
            onValueChange={(next) => onHpChange('hpCurrent', next)}
            showIcon={false}
            className="text-foreground h-auto w-20 p-0 text-right font-mono text-5xl font-bold tabular-nums md:text-5xl @[16rem]:w-24"
          />
          <div className="flex items-baseline gap-1 self-end px-1 pb-1.5 font-bold">
            <span className="text-muted-foreground text-lg" aria-hidden="true">
              /
            </span>
            <span className="text-muted-foreground font-mono text-lg tabular-nums">{maxHp}</span>
          </div>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('gainHp')}
          onClick={() => onHpChange('hpCurrent', Math.min(hpCeiling, currentHp + 1))}
          disabled={currentHp >= hpCeiling}
          className="h-9 w-9 rounded-full pointer-coarse:size-11"
        >
          <AppIcon name="Plus" size={16} />
        </Button>
      </div>
      {/* Own line: next to the buttons it overflowed narrow cards */}
      {tempHp > 0 && (
        <div className="text-warning-flare -mt-1 flex items-baseline font-bold">
          <span className="text-xs">(+</span>
          <NumberInput
            ghost
            aria-label={t('tempHp')}
            value={tempHp}
            min={0}
            max={SMALLINT_MAX}
            onValueChange={(next) => onHpChange('hpTemp', next)}
            showIcon={false}
            className="text-warning-flare h-auto w-8 p-0 text-center font-mono text-xs font-bold md:text-xs pointer-coarse:h-11 pointer-coarse:w-11"
          />
          <span className="text-xs">)</span>
        </div>
      )}

      <HealthBar
        current={currentHp ?? 0}
        max={maxHp || 1}
        temp={tempHp ?? 0}
        className="mt-4 w-full px-2"
      />
    </div>
  );
};

export function HealthPointsCard({
  currentHp,
  maxHp,
  hpCeiling = maxHp,
  tempHp,
  onHpChange,
  action,
  footer,
  className,
  ...props
}: HealthPointsCardProps) {
  return (
    <Card
      className={cn(
        'group hover:border-danger-muted bg-background/60 @container relative flex min-h-[160px] flex-col justify-between overflow-hidden p-4 shadow-sm transition-colors',
        className,
      )}
      {...props}
    >
      {/* Background glow matching HP state */}
      <div className="bg-danger-surface absolute -right-10 -bottom-10 h-32 w-32 rounded-full blur-3xl" />

      <HealthHeader action={action} />
      <HealthValues
        currentHp={currentHp}
        maxHp={maxHp}
        hpCeiling={hpCeiling}
        tempHp={tempHp}
        onHpChange={onHpChange}
      />
      {footer && <div className="relative flex justify-center">{footer}</div>}
    </Card>
  );
}
