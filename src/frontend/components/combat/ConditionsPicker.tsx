'use client';

import * as React from 'react';

import { useTranslations } from 'next-intl';

import { ConditionHint } from '@frontend/components/content/ConditionHint';
import { LoadError } from '@frontend/components/shared/LoadError';
import { LoadingState } from '@frontend/components/shared/LoadingState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@frontend/components/ui/tabs';
import { useConditions } from '@frontend/hooks/useConditions';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { cn } from '@frontend/lib/utils';

import type { ActiveCondition } from '@backend/contexts/combat/domain/Encounter';

import { EDITIONS, type Edition } from '@shared/systems/dnd5e/content/editions';

const MAX_LEVEL = 6;

interface ConditionsPickerProps {
  value: ActiveCondition[];
  /** The edition whose tab opens first (the party's). */
  defaultEdition: Edition;
  /** Gets the whole list, conditions of the other edition included. */
  onChange: (next: ActiveCondition[]) => void;
  /** The button that opens the dialog. */
  children: React.ReactNode;
}

/** A dialog with one switch per condition, a tab per edition; exhaustion also has its level. */
export function ConditionsPicker({
  value,
  defaultEdition,
  onChange,
  children,
}: ConditionsPickerProps) {
  const t = useTranslations('conditions');
  const catalog = useConditions();
  const { list } = catalog;
  const load = useLoadFailure({
    failed: catalog.failed,
    loaded: list.length > 0,
    isFetching: catalog.isFetching,
    refetch: catalog.refetch,
  });
  const active = new Map(value.map((c) => [c.key, c]));

  const toggle = (key: string, hasLevels: boolean) => {
    if (active.has(key)) return onChange(value.filter((c) => c.key !== key));
    onChange([...value, { key, level: hasLevels ? 1 : null }]);
  };
  const setLevel = (key: string, level: number) =>
    onChange(value.map((c) => (c.key === key ? { ...c, level } : c)));

  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('pickerDescription')}</DialogDescription>
        </DialogHeader>
        {load.failed ? (
          <LoadError title={t('loadError')} load={load} />
        ) : catalog.isLoading ? (
          <LoadingState thematic />
        ) : (
          <Tabs defaultValue={defaultEdition}>
            <TabsList>
              {EDITIONS.map((edition) => (
                <TabsTrigger key={edition} value={edition} className="pointer-coarse:min-h-11">
                  {edition}
                </TabsTrigger>
              ))}
            </TabsList>
            {EDITIONS.map((edition) => (
              <TabsContent key={edition} value={edition}>
                <ul className="flex flex-col gap-1">
                  {list
                    .filter((c) => c.edition === edition)
                    .map((c) => {
                      const on = active.get(c.key);
                      const hasLevels = c.maxLevel !== null;
                      return (
                        // Fixed columns: the Exhaustion stepper sits between the switch and the
                        // book instead of wrapping both onto a line of their own
                        <li
                          key={c.key}
                          className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3"
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={!!on}
                            onClick={() => toggle(c.key, hasLevels)}
                            className="focus-ring col-start-1 flex min-h-11 cursor-pointer items-center gap-3 rounded-sm text-left"
                          >
                            <span
                              aria-hidden="true"
                              className={cn(
                                'border-border relative h-5 w-9 shrink-0 rounded-full border transition-colors',
                                on ? 'bg-primary border-primary' : 'bg-muted',
                              )}
                            >
                              <span
                                className={cn(
                                  'absolute top-0.5 left-0.5 size-3.5 rounded-full transition-transform',
                                  // The knob changes colour too: the same one on and off read as "on"
                                  // in the light theme
                                  on ? 'bg-primary-on translate-x-4' : 'bg-muted-foreground',
                                )}
                              />
                            </span>
                            <span className={cn(!on && 'text-muted-foreground')}>{c.name}</span>
                          </button>
                          {on && hasLevels && (
                            <NumberStepper
                              label={t('exhaustionLevel')}
                              value={on.level ?? 1}
                              min={1}
                              max={c.maxLevel ?? MAX_LEVEL}
                              onChange={(level) => setLevel(c.key, level)}
                              containerClassName="col-start-2 py-0"
                            />
                          )}
                          <span className="col-start-3">
                            <ConditionHint conditionKey={c.key} accessibleName={c.name}>
                              <AppIcon name="Book" size={16} aria-hidden="true" />
                            </ConditionHint>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </TabsContent>
            ))}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
