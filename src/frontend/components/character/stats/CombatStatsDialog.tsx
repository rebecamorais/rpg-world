'use client';

import { useTranslations } from 'next-intl';

import { PactSlotsSettings } from '@frontend/components/character/magic-system/dnd5e/PactSlotsSettings';
import { Button } from '@frontend/components/ui/button';
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@frontend/components/ui/dialog';
import { FieldLabel } from '@frontend/components/ui/field';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@frontend/components/ui/tabs';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { characterTheme } from '@frontend/lib/color-utils';

import { DraftDialogFooter } from './DraftDialogFooter';

type MagicSystem = 'slots' | 'points';
export type CombatConfigSection = 'hp' | 'magic';

/**
 * Settings of one sheet card. Changes go to the sheet's draft right away, like any other edit on
 * the sheet; the sheet's save bar is what saves them.
 */
export const CombatStatsDialog = ({
  section,
  system,
  onCloseAutoFocus,
}: {
  /** Hit points or the magic system: each card opens its own part. */
  section: CombatConfigSection;
  /** The magic the sheet tracks, null when none. */
  system: MagicSystem | null;
  onCloseAutoFocus?: (event: Event) => void;
}) => {
  const character = useLoadedCharacter();
  const { update } = useCharacterActions();
  const { isChanging } = useCharacterMeta();
  const t = useTranslations('combatStats');
  const tm = useTranslations('magicSystem');
  const tcommon = useTranslations('common');
  // Same look as the steppers' labels (text-label), and the tabs keep the case of their text
  const tab = 'data-[state=active]:bg-muted data-[state=active]:text-foreground h-7 text-sm';

  return (
    <DialogContent
      onCloseAutoFocus={onCloseAutoFocus}
      className="character-context border-border bg-background p-0 shadow-2xl sm:max-w-[420px]"
      style={characterTheme(character.accentColor).style}
    >
      <DialogHeader className="border-border border-b p-6 pb-4">
        <div className="flex items-center gap-2">
          <AppIcon name="Settings2" size="sm" className="text-muted-foreground" />
          <DialogTitle>{section === 'hp' ? t('configureHp') : tm('titleConfig')}</DialogTitle>
          <DialogDescription className="sr-only">
            {section === 'hp' ? t('configureHpDescription') : tm('configDescription')}
          </DialogDescription>
        </div>
      </DialogHeader>

      {section === 'hp' && (
        <div className="flex flex-col gap-6 p-6">
          <div className="flex items-center gap-2 pb-2">
            <AppIcon name="Heart" size="sm" className="text-danger-flare" />
            <h3 className="text-label text-muted-foreground">{t('hitPoints')}</h3>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <FieldLabel htmlFor="hpMax">{t('hitPointsMax')}</FieldLabel>
              <NumberInput
                id="hpMax"
                value={character.hpMax}
                min={1}
                max={32_767}
                onValueChange={(hpMax) => update({ hpMax })}
                className="border-border bg-muted focus:border-border h-9 transition-colors"
              />
            </div>

            <NumberStepper
              label={t('tempHp')}
              value={character.hpTemp || 0}
              onChange={(hpTemp) => update({ hpTemp })}
              max={2000}
            />
          </div>
        </div>
      )}

      {section === 'magic' && (
        // Off while the slots change rows: an edit made now would start from the old ones
        <fieldset
          disabled={isChanging}
          aria-busy={isChanging}
          aria-describedby={isChanging ? 'magic-settings-busy' : undefined}
          className="flex min-w-0 flex-col gap-6 p-6"
        >
          <div className="flex items-center gap-2 pb-2">
            <AppIcon name="Sparkles" size="sm" className="text-info-flare" />
            <h3 className="text-label text-muted-foreground">{tm('systemUsed')}</h3>
          </div>

          {isChanging && (
            <p
              id="magic-settings-busy"
              role="status"
              className="text-caption text-muted-foreground"
            >
              {tm('busyHint')}
            </p>
          )}

          <Tabs
            // Nothing tracked yet: it opens on the slots, the rule most classes use
            value={system ?? 'slots'}
            onValueChange={(val) => update({ spellcastingSystem: val as MagicSystem })}
            className="w-full"
          >
            <TabsList className="border-border bg-muted grid w-full grid-cols-2 border p-1">
              <TabsTrigger value="slots" className={tab}>
                {tm('spellSlots')}
              </TabsTrigger>
              <TabsTrigger value="points" className={tab}>
                {tm('spellPoints')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="slots" className="mt-4 space-y-1">
              <PactSlotsSettings />
              {/* Names the group of steppers below: a <label> needs a single control to point at */}
              <p id="spell-slots-capacity" className="text-label text-muted-foreground mb-2">
                {tm('slotsCapacity')}
              </p>
              <div
                role="group"
                aria-labelledby="spell-slots-capacity"
                className="flex flex-col gap-1 pr-2"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
                  const level = lvl.toString();
                  return (
                    <NumberStepper
                      key={lvl}
                      // Same name as the card's levels
                      label={tm('level', { level: lvl })}
                      value={character.spellSlots?.[level]?.max || 0}
                      onChange={(max) =>
                        update({
                          spellSlots: {
                            ...character.spellSlots,
                            [level]: { max, used: character.spellSlots?.[level]?.used || 0 },
                          },
                        })
                      }
                    />
                  );
                })}
              </div>
            </TabsContent>

            <TabsContent value="points" className="mt-4 space-y-4">
              <div className="space-y-2">
                <FieldLabel htmlFor="spell-points-capacity">{tm('pointsCapacity')}</FieldLabel>
                <NumberInput
                  id="spell-points-capacity"
                  value={character.spellPoints?.max ?? 0}
                  min={0}
                  max={10_000}
                  onValueChange={(max) =>
                    update({ spellPoints: { current: character.spellPoints?.current ?? 0, max } })
                  }
                  className="border-border bg-muted focus:border-border h-9 transition-colors"
                />
              </div>
            </TabsContent>
          </Tabs>
        </fieldset>
      )}

      {/* The settings go into the draft: the sheet still needs saving (its bar is under this) */}
      <DraftDialogFooter className="border-border bg-muted/50 border-t p-6">
        <DialogClose asChild>
          <Button variant="character" className="h-9 px-6">
            {tcommon('done')}
          </Button>
        </DialogClose>
      </DraftDialogFooter>
    </DialogContent>
  );
};
