'use client';

import React from 'react';

import { useTranslations } from 'next-intl';

import { AppIcon } from '@frontend/components/ui/icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@frontend/components/ui/tooltip';
import { MECHANIC_ICONS } from '@frontend/constants/damage-themes';
import { cn } from '@frontend/lib/utils';
import { Spell } from '@frontend/types/spells';

import { SpellComponentDisplay, SpellDisplayValues } from '../hooks/useSpellDisplay';

interface SpellHeaderProps {
  spell: Spell;
  isExpanded: boolean;
  mainIcon: string;
  displayValues: SpellDisplayValues;
  /** Shows the "learned" badge (spell search). */
  isLearned?: boolean;
  /** Shows the level; off where the cards are already grouped by level (spellbook). */
  showLevel?: boolean;
  /** Quick action at the end of the header, visible even when the card is collapsed. */
  action?: React.ReactNode;
  /** Grimoire: an emblem (the school's) in place of the game icon. */
  icon?: React.ReactNode;
  /** Grimoire: the class that keeps an effect from getting in the way of the name and details. */
  textVeil?: string;
}

/** One item of the details line; the line puts a separator between items. */
function Detail({
  icon,
  className,
  children,
}: {
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <li className={cn('flex items-center gap-1', className)}>
      {icon}
      {children}
    </li>
  );
}

// `'•' / ''`: a visual separator with empty alt text, so screen readers don't say "bullet"
const SEPARATOR =
  "[&>li+li]:before:text-muted-foreground/40 [&>li+li]:before:mr-1 [&>li+li]:before:content-['•'_/_'']";

const LEARNED_ICON_ONLY = 'max-sm:[&>li:first-child+li]:before:content-none';

export const SpellHeader = React.memo(
  ({
    spell,
    isExpanded,
    mainIcon,
    displayValues,
    isLearned,
    showLevel,
    action,
    icon,
    textVeil,
  }: SpellHeaderProps) => (
    <header className="flex items-center gap-3 sm:gap-4">
      <div
        className={cn(
          'bg-spell-surface text-spell-flare ring-spell-muted shrink-0 rounded-lg ring-1',
          // An emblem fills the same 44px box the game icon sits in
          icon ? 'size-11 p-1' : 'p-2.5',
        )}
        aria-hidden="true"
        // Where a Grimoire effect's opening ripple starts (inert otherwise)
        data-grimoire-origin=""
      >
        {icon ?? <AppIcon variant="game" name={mainIcon} size="lg" />}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <div className="flex items-center justify-between gap-4">
          <div className={cn('flex min-w-0 items-center gap-2', textVeil)}>
            {/* Two lines before cutting, between words: truncated on a phone, "Bola de Fogo" and
                "Bola de Fogo Adiável" both read "Bola ..." */}
            <h3
              id={`spell-name-${spell.id}`}
              title={spell.name}
              className="text-foreground font-display line-clamp-2 text-lg font-semibold break-normal hyphens-auto"
            >
              {spell.name}
            </h3>
            {spell.ritual && (
              <div className="flex shrink-0 items-center space-x-1">
                <AppIcon
                  variant="game"
                  name={MECHANIC_ICONS.ritual}
                  size="xs"
                  className="text-info-flare shrink-0"
                  aria-hidden="true"
                />
                <span className="sr-only">{displayValues.ritualLabel}</span>
              </div>
            )}
            {/* Closed, the school shows only in the emblem (aria-hidden): say it to screen
                readers too. Open, the details line already names it */}
            {icon && !isExpanded && <span className="sr-only">{displayValues.school}</span>}
          </div>
        </div>

        {/* Caption type: uppercase would read "18 m" as "18M" and "8d6" as "8D6". Only the level
            and the school, words, take the label style */}
        <div className="text-caption text-muted-foreground mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {/* Open, the chips below carry casting time, range and duration: the header says
              what the spell is (level, school, damage) instead of repeating them */}
          <ul
            className={cn(
              'flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1',
              SEPARATOR,
              // On phones "Learned" is only its check: no "•" after it ("✓ • Level 3")
              isLearned && LEARNED_ICON_ONLY,
              textVeil,
            )}
          >
            {isLearned && (
              <Detail
                className="text-success-flare"
                icon={<AppIcon name="Check" size="xs" aria-hidden="true" />}
              >
                {/* On phones the check button already shows it; keep the text for screen readers */}
                <span className="max-sm:sr-only">{displayValues.learnedBadgeLabel}</span>
              </Detail>
            )}

            {showLevel && (
              <Detail className="text-label text-foreground">{displayValues.level}</Detail>
            )}

            {isExpanded ? (
              <Detail className="text-label">{displayValues.school}</Detail>
            ) : (
              <Detail
                icon={
                  <AppIcon
                    variant="game"
                    name={MECHANIC_ICONS.castingTime}
                    size="xs"
                    className="opacity-60"
                    aria-hidden="true"
                  />
                }
              >
                <span className="truncate">
                  <span className="sr-only">{displayValues.castingTimePrefix}: </span>
                  {displayValues.compactCastingTime}
                </span>
              </Detail>
            )}

            {displayValues.edition && (
              <Detail>
                <span className="sr-only">{displayValues.editionPrefix}: </span>
                {displayValues.edition}
              </Detail>
            )}

            {spell.homebrew && <HomebrewDetail invalid={spell.homebrew.invalid === true} />}

            {displayValues.damage && (
              <Detail
                className="text-spell-flare"
                icon={<AppIcon variant="game" name={mainIcon} size="xs" aria-hidden="true" />}
              >
                <span className="sr-only">{displayValues.allDamageLabel}: </span>
                {displayValues.damage}
              </Detail>
            )}

            {/* Verbal, somatic, material: on the details line, so the title's corner stays free */}
            {displayValues.components.length > 0 && (
              <li className="pointer-events-auto flex items-center">
                {displayValues.components.map((comp: SpellComponentDisplay) => (
                  <Tooltip key={comp.letter}>
                    <TooltipTrigger asChild>
                      {/* Not focusable: the label is already in the text for screen readers. */}
                      <span className="flex size-5 items-center justify-center">
                        <span className="sr-only">{comp.label}</span>
                        <AppIcon
                          variant="game"
                          name={comp.icon}
                          size="xs"
                          className={cn('shrink-0', comp.color)}
                          aria-hidden="true"
                        />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      <p className="text-foreground font-semibold">{comp.label}</p>
                      {comp.hint && <p className="text-muted-foreground">{comp.hint}</p>}
                    </TooltipContent>
                  </Tooltip>
                ))}
              </li>
            )}
          </ul>

          {/* Wraps instead of running past the card's edge at 320px ("INSTANTÂNE") */}
          {!isExpanded && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1">
                <AppIcon name="Crosshair" size="xs" className="opacity-60" aria-hidden="true" />
                <span>
                  <span className="sr-only">{displayValues.rangePrefix}: </span>
                  {displayValues.range}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <AppIcon
                  variant="game"
                  name={MECHANIC_ICONS.duration}
                  size="xs"
                  className="opacity-60"
                  aria-hidden="true"
                />
                <span>
                  <span className="sr-only">{displayValues.durationPrefix}: </span>
                  {displayValues.duration}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {action && <div className="pointer-events-auto shrink-0">{action}</div>}
    </header>
  ),
);

SpellHeader.displayName = 'SpellHeader';

/**
 * Made by the person, not from a book: the same word the backpack uses. Damaged saved data says so
 * here, on the closed card too, since its level and fields can't be trusted.
 */
function HomebrewDetail({ invalid }: { invalid: boolean }) {
  const t = useTranslations('homebrew');
  return (
    <>
      <Detail className="text-character-flare">{t('badge')}</Detail>
      {/* On the card's solid color: over the brightest effect this red would fall under 4.5:1 */}
      {invalid && (
        <Detail className="text-danger-flare bg-card rounded-sm px-1 py-0.5">
          {t('invalidBadge')}
        </Detail>
      )}
    </>
  );
}
