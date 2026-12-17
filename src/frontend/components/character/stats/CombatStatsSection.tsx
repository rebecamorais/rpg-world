'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { MagicSystemCard } from '@frontend/components/character/MagicSystemCard';
import { PactSlotsInvite } from '@frontend/components/character/magic-system/dnd5e/PactSlotsInvite';
import { usePactSlots } from '@frontend/components/character/magic-system/dnd5e/usePactSlots';
import { HealthPointsCard } from '@frontend/components/character/stats/HealthPointsCard';
import { Button } from '@frontend/components/ui/button';
import { Card, CardContent, CardHeader } from '@frontend/components/ui/card';
import { Dialog } from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { NumberInput } from '@frontend/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frontend/components/ui/select';
import { StatBlock } from '@frontend/components/ui/stat-block';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useClassBasics } from '@frontend/hooks/useClassBasics';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import {
  hitDiceAvailable,
  inheritHitDie,
  setHitDiceSpent,
  setHitDie,
  setSpellPoints,
  setSpellSlots,
} from '@frontend/lib/character-sheet-updates';
import { cn } from '@frontend/lib/utils';

import { calculatePassivePerception } from '@shared/systems/dnd5e/calculations';
import { effectiveHitDie } from '@shared/systems/dnd5e/class-defaults';
import { HIT_DIE_OPTIONS } from '@shared/systems/dnd5e/hit-dice';
import { magicSystemOf } from '@shared/systems/dnd5e/magic-system';
import { setPactUsed, sheetMagicSystem } from '@shared/systems/dnd5e/pact-slots';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import { AdjustHitPoints } from './AdjustHitPoints';
import { CombatConfigSection, CombatStatsDialog } from './CombatStatsDialog';
import { SpellcastingNumbers } from './dnd5e/SpellcastingNumbers';

// Sized to its content, so a unit (speed's "m") sits right after the number
const STAT_INPUT =
  'field-sizing-content h-7 w-auto min-w-[1ch] p-0 font-mono text-xl font-bold focus-visible:px-1 md:text-xl pointer-coarse:h-11 pointer-coarse:min-w-11 pointer-coarse:text-center';

/** The select's value for "back to the class's die": not a die, so it never gets stored. */
const FOLLOW_CLASS = 'class';

const CombatHeader = ({ className }: { className?: string }) => {
  const t = useTranslations('combatStats');
  const character = useLoadedCharacter();
  const tCharacters = useTranslations('characters');
  const { update, saveNow } = useCharacterActions();
  const tRemaining = useTranslations('hitDiceRemaining');
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  const level = character.level;
  const available = hitDiceAvailable(character);
  // The die the player set, else the class's; a sheet with neither shows a d8
  const {
    die: hitDie,
    source: hitDieSource,
    classDefault: classHitDie,
  } = effectiveHitDie(character.hitDice, useClassBasics());
  // Only where it shows: a die set by hand that is the class's anyway needs no way back
  const canFollowClass =
    hitDieSource === 'manual' && classHitDie !== null && classHitDie !== hitDie;
  const passivePerception = calculatePassivePerception(
    character.attributes.WIS ?? 10,
    character.level,
    character.skills?.PERCEPTION?.isProficient ?? false,
    character.skills?.PERCEPTION?.expertise ?? false,
  );

  return (
    // Columns by the card's own width, not the screen's: with the sidebar open, or in the party's
    // sheet panel, the card is much narrower than the viewport. Five fit from 34rem. The hit dice
    // block holds three things ("5/5 d8"): two columns while there are three, a wider one once all
    // five sit side by side
    <CardHeader
      className={cn(
        'border-border bg-muted/30 @container border-b px-4 py-4 md:px-6 md:py-3',
        className,
      )}
    >
      <div
        data-testid="combat-stats"
        className="grid grid-cols-3 gap-3 @min-[34rem]:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.5fr)_minmax(0,1fr)]"
      >
        <StatBlock icon="shoulder-armor" label={t('armorClass')} hint={t('hints.armorClass')}>
          <NumberInput
            ghost
            aria-label={t('armorClass')}
            value={character.ac ?? 0}
            min={0}
            max={1_000}
            onValueChange={(ac) => update({ ac })}
            showIcon={false}
            className={STAT_INPUT}
          />
        </StatBlock>

        <StatBlock icon="stopwatch" label={t('initiative')} hint={t('hints.initiative')}>
          <NumberInput
            ghost
            aria-label={t('initiative')}
            // Initiative can be negative, and the iPhone's numeric keypad has no minus sign
            inputMode="text"
            signed
            value={character.initiative}
            min={-1_000}
            max={1_000}
            onValueChange={(initiative) => update({ initiative })}
            showIcon={false}
            className={STAT_INPUT}
          />
        </StatBlock>

        <StatBlock
          icon="boot-prints"
          label={t('speed')}
          shortLabel={t('speedShort')}
          hint={t('hints.speed')}
          unit={t('speedUnit')}
        >
          <NumberInput
            ghost
            decimal
            aria-label={t('speed')}
            value={character.speed ?? 9}
            min={0}
            max={10_000}
            onValueChange={(speed) => update({ speed })}
            showIcon={false}
            className={STAT_INPUT}
          />
        </StatBlock>

        <StatBlock
          id="sheet-hit-dice"
          className="col-span-2 @min-[34rem]:col-span-1"
          icon="dice-target"
          label={t('hitDice')}
          hint={t('hints.hitDice')}
        >
          {/* Dice left to spend, of one per level: "3/5 d6" */}
          <NumberInput
            ghost
            aria-label={tRemaining('label')}
            // Where the rest checklist's "go" lands
            data-rest-focus
            value={available}
            min={0}
            max={level}
            disabled={readOnly}
            // Spending a die is play, not a sheet edit: it saves at once
            onValueChange={(left) => saveNow(setHitDiceSpent(level - left))}
            showIcon={false}
            className={STAT_INPUT}
          />
          <span data-testid="hit-dice-total" className="text-muted-foreground text-base">
            <span aria-hidden="true">/</span>
            {level}
          </span>
          <Select
            value={hitDie}
            onValueChange={(val) => {
              const die = HIT_DIE_OPTIONS.find((option) => option === val);
              if (die) update(setHitDie(die));
              else if (val === FOLLOW_CLASS) update(inheritHitDie());
            }}
          >
            <SelectTrigger
              aria-label={t('hitDice')}
              className="ml-1.5 h-7 gap-0.5 border-none bg-transparent p-0 font-mono text-base font-bold shadow-none backdrop-blur-none hover:bg-transparent pointer-coarse:h-11 pointer-coarse:min-w-11 [&>span]:line-clamp-none"
            >
              <SelectValue>{hitDie}</SelectValue>
            </SelectTrigger>
            <SelectContent className="min-w-[80px]">
              {HIT_DIE_OPTIONS.map((key) => (
                <SelectItem key={key} value={key} className="font-mono">
                  {t(`diceOptions.${key}`)}
                </SelectItem>
              ))}
              {canFollowClass && (
                <SelectItem value={FOLLOW_CLASS}>
                  {t('followClassDie', { die: classHitDie })}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </StatBlock>
        <StatBlock
          icon="Eye"
          iconVariant="system"
          label={tCharacters('passivePerception')}
          shortLabel={t('passivePerceptionAbbr')}
          hint={t('hints.passivePerception')}
        >
          {/* As tall as the fields beside it on a touch screen, so the numbers line up */}
          <span className="pointer-coarse:leading-11">{passivePerception}</span>
        </StatBlock>
      </div>
    </CardHeader>
  );
};

/**
 * Spends or gets back a slot, read on the server copy: the level's capacity is a sheet edit
 * (the card's settings) and stays in the draft until the sheet is saved. A level that is only in
 * the draft has nothing to spend on the server yet: no change (see `spend`).
 */
const setSlotUsed =
  (level: string, used: number) =>
  (c: DnD5eCharacter): Partial<DnD5eCharacter> => {
    const slot = c.spellSlots?.[level];
    return slot ? { spellSlots: { ...c.spellSlots, [level]: { ...slot, used } } } : {};
  };

// saveNow already showed the error and put the server's value back on screen
const ignore = () => {};

/** Small gear in a card's corner that opens that card's settings. */
const CardConfigButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button
    variant="ghost"
    size="icon"
    aria-label={label}
    data-card-config
    onClick={onClick}
    className="text-muted-foreground hover:text-character-flare touch-target relative z-10 h-7 w-7"
  >
    <AppIcon name="Settings2" size={14} />
  </Button>
);

const ResourceGrid = ({
  magicFirst,
  magicClassName,
}: {
  magicFirst: boolean;
  magicClassName?: string;
}) => {
  const t = useTranslations('combatStats');
  const tm = useTranslations('magicSystem');
  const character = useLoadedCharacter();
  const { update, saveNow } = useCharacterActions();
  const { id, isChanging } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  // Kept out of the cards: switching the magic system swaps the card, which would close it
  const [config, setConfig] = useState<CombatConfigSection | null>(null);
  // A character with no magic gets no empty card, only the way to set it up
  const { pact, content, loading } = usePactSlots();
  const chosenSystem = sheetMagicSystem(character, pact);
  const nothingSaved =
    !pact?.separate && magicSystemOf({ ...character, spellcastingSystem: undefined }) === null;
  // Chosen but still empty: only who can fill it needs to see it
  const magicSystem = readOnly && nothingSaved ? null : chosenSystem;

  /** A tap on an ordinary slot. On a level not saved yet it joins that edit, in the draft. */
  const spend = async (level: string, max: number, used: number) => {
    let saved: boolean | undefined;
    await saveNow((sheet) => {
      saved ??= !!sheet.spellSlots?.[level];
      return setSlotUsed(level, used)(sheet);
    });
    if (saved === false) update(setSpellSlots(level, max, used));
  };

  const hitPoints = (
    <HealthPointsCard
      key="hp"
      id="sheet-hp"
      currentHp={character.hpCurrent ?? 0}
      maxHp={character.hpMax || 1}
      tempHp={character.hpTemp ?? 0}
      // Play, not editing: saved at once like the Adjust HP, never left in the draft
      onHpChange={(field, value) => saveNow({ [field]: value }).catch(ignore)}
      action={<CardConfigButton label={t('configureHp')} onClick={() => setConfig('hp')} />}
      footer={
        !readOnly && (
          <AdjustHitPoints>
            <Button variant="outline" size="sm">
              {t('adjustHp')}
            </Button>
          </AdjustHitPoints>
        )
      }
    />
  );
  const magic = magicSystem ? (
    <MagicSystemCard
      key="magic"
      className={magicClassName}
      id="sheet-spell-slots"
      character={character}
      onPointsChange={(field, value) => saveNow(setSpellPoints(field, value)).catch(ignore)}
      onSlotsChange={(level, max, used) => spend(level, max, used).catch(ignore)}
      pact={pact}
      busy={isChanging}
      onPactChange={(used) => saveNow(setPactUsed(content, () => used)).catch(ignore)}
      action={<CardConfigButton label={tm('configure')} onClick={() => setConfig('magic')} />}
    />
  ) : (
    // Not while the class is on its way: it may bring pact slots, and the card with them
    !readOnly &&
    !loading && (
      <div key="magic" id="sheet-spell-slots" className="flex items-center justify-center">
        <Button variant="ghost" size="sm" onClick={() => setConfig('magic')}>
          <AppIcon name="Sparkles" size="sm" aria-hidden="true" />
          {tm('setUp')}
        </Button>
      </div>
    )
  );

  return (
    // Side by side only when each card has room for its row of − value +: the card's width decides,
    // not the screen's (sidebar open at 768px, the party's sheet panel)
    <CardContent className="@container p-4 sm:p-6">
      <div className={cn('grid grid-cols-1 gap-6', magicSystem && '@xl:grid-cols-2')}>
        {magicFirst && magicSystem ? [magic, hitPoints] : [hitPoints, magic]}
      </div>
      {!readOnly && <PactSlotsInvite />}
      <SpellcastingNumbers />

      <Dialog open={config !== null} onOpenChange={(open) => !open && setConfig(null)}>
        {config && (
          <CombatStatsDialog
            section={config}
            system={magicSystem}
            onCloseAutoFocus={(event) => {
              // "Set up magic" gave way to the card: the focus goes to the card's gear
              const card = document.getElementById('sheet-spell-slots');
              if (config !== 'magic' || card?.contains(document.activeElement)) return;
              const button = card?.querySelector<HTMLElement>('[data-card-config], button');
              if (!button) return;
              event.preventDefault();
              button.focus();
            }}
          />
        )}
      </Dialog>
    </CardContent>
  );
};

/**
 * The combat numbers, then the hit points and the magic. On a phone or a tablet the VitalsBar
 * already has the numbers and the hit points on top, so there the magic comes first and the numbers
 * last, in the page as on screen; the party's panel has no bar.
 */
export default function CombatStatsSection() {
  const { id } = useCharacterMeta();
  const { embedded } = useSheetSource(id);
  // null on the server and while hydrating: the one-column order, drawn as the desktop by CSS
  const desktop = useMediaQuery('(min-width: 1024px)');
  const unknown = desktop === null;
  const vitalsBar = !embedded && !desktop;
  const numbers = (
    <CombatHeader
      key="numbers"
      className={cn(
        vitalsBar && 'border-t border-b-0',
        vitalsBar && unknown && 'lg:order-first lg:border-t-0 lg:border-b',
      )}
    />
  );
  const cards = (
    <ResourceGrid
      key="cards"
      magicFirst={vitalsBar}
      magicClassName={cn(vitalsBar && unknown && 'lg:order-last')}
    />
  );
  return (
    <Card className="flex flex-col overflow-hidden shadow-sm">
      {vitalsBar ? [cards, numbers] : [numbers, cards]}
    </Card>
  );
}
