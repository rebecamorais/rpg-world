'use client';

import React, { useEffect, useMemo, useState } from 'react';

import type { CardBorder } from '@frontend/components/grimoire/card-border/types';
import {
  effectTextBackdrop,
  effectTextVeil,
} from '@frontend/components/grimoire/card-effect/CardEffect';
import type { CardEffect } from '@frontend/components/grimoire/card-effect/types';
import { AppIcon } from '@frontend/components/ui/icon';
import { useIsSpellPending } from '@frontend/hooks/useCharacterSpells';
import { listedLevel } from '@frontend/lib/spell-level';
import { cn } from '@frontend/lib/utils';
import type { Spell } from '@frontend/types/spells';

import { SpellBackground } from './SpellBackground';
import { useSpellDisplay } from './hooks/useSpellDisplay';
import { SpellActions } from './parts/SpellActions';
import { SpellChipsRow } from './parts/SpellChipsRow';
import { SpellDetails } from './parts/SpellDetails';
import { SpellHeader } from './parts/SpellHeader';
import { LearnSpellAction, PrepareSpellAction } from './parts/SpellQuickAction';

interface SpellCardProps {
  spell: Spell;
  /** Whose spellbook the card belongs to, so it only waits on that character's writes. */
  characterId?: string;
  isExpanded?: boolean;
  /** Called with the spell's id; a stable function lets the card skip re-rendering. */
  onToggle?: (id: string) => void;
  onForgetSpell?: (id: string) => void;
  onTogglePrepared?: (id: string, isPrepared: boolean) => void;
  onLearnSpell?: (id: string) => void;
  isLearned?: boolean;
  showLevel?: boolean;
  /*
   * The Grimoire (spellGrimoireOf gives all three; the lab picks them one by one). Without them
   * the card renders exactly as before. Pass stable objects, or the memo re-renders every card.
   */
  /** The open card's effect, in place of the current background. */
  effect?: CardEffect;
  /** An emblem in place of the header's game icon. */
  icon?: React.ReactNode;
  /** Border effects: the arcane border when open, a hover effect, an opening effect. */
  border?: CardBorder;
}

export const SpellCard = React.memo(function SpellCard({
  spell,
  characterId,
  isExpanded = false,
  onToggle,
  onForgetSpell,
  onTogglePrepared,
  onLearnSpell,
  isLearned,
  showLevel,
  effect,
  icon,
  border,
}: SpellCardProps) {
  const { theme, mainIcon, displayValues } = useSpellDisplay(spell);
  // This spell's own write, not the whole list's: the other cards stay usable meanwhile
  const pending = useIsSpellPending(spell.id, characterId);

  // A cantrip is never prepared, but one left marked (its author changed the level) can be unmarked
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const canPrepare = listedLevel(spell) !== 0 || spell.isPrepared;
  const quickAction = onLearnSpell ? (
    <LearnSpellAction
      isLearned={!!isLearned}
      learnLabel={displayValues.learnLabel}
      forgetLabel={displayValues.forgetLabel}
      pending={pending}
      onLearn={() => onLearnSpell(spell.id)}
      onForget={() => onForgetSpell?.(spell.id)}
    />
  ) : onTogglePrepared && canPrepare ? (
    <PrepareSpellAction
      isPrepared={!!spell.isPrepared}
      prepareLabel={displayValues.prepareLabel}
      unprepareLabel={displayValues.unprepareLabel}
      pending={pending}
      onToggle={() => {
        // Unmarked, a cantrip has no button anymore: the focus goes to the card before it leaves
        if (listedLevel(spell) === 0) toggleRef.current?.focus();
        onTogglePrepared(spell.id, !spell.isPrepared);
      }}
    />
  ) : null;

  const cardStyles = useMemo(
    () =>
      ({
        '--spell-color': theme.hex,
        // Grimoire effects and borders take the spell's color
        ...((effect || border) && { '--grimoire-tint': 'var(--spell-color)' }),
        contentVisibility: 'auto',
        // Height of a collapsed card, so off-screen cards don't make the scrollbar jump
        containIntrinsicSize: 'auto 96px',
      }) as React.CSSProperties,
    [theme.hex, effect, border],
  );

  // The spell's color lives in this stripe, the icon and the badges; the surface stays plain
  const stripe = <span aria-hidden="true" className="bg-spell absolute inset-y-0 left-0 w-1" />;
  // The open card's background: the Grimoire effect when there is one, else today's
  const openLayer =
    isExpanded &&
    (effect ? (
      <AfterNextFrame>{effect.layers()}</AfterNextFrame>
    ) : (
      <SpellVFX mainIcon={mainIcon} spell={spell} />
    ));

  return (
    <article
      className={cn(
        'spell-context group bg-card relative overflow-hidden rounded-xl border p-4 pl-5 outline-none sm:p-5 sm:pl-6',
        'transition-[border-color] duration-200',
        // The keyboard ring is the card's, not the toggle's: on the open card the background
        // layers cover the button, and an outline is painted over the card's own content
        'has-[>button:focus-visible]:outline-spell-flare has-[>button:focus-visible]:outline-2 has-[>button:focus-visible]:-outline-offset-2 has-[>button:focus-visible]:outline-solid',
        isExpanded ? 'border-spell-muted' : 'border-border hover:border-spell-muted',
        border?.className,
      )}
      style={cardStyles}
      aria-labelledby={`spell-name-${spell.id}`}
      data-grimoire-host={effect ? '' : undefined}
      data-border-hover={border?.hover ?? undefined}
      data-border-open={border && isExpanded ? '' : undefined}
    >
      {stripe}

      {/* Primary Toggle Action (Clickable Background) */}
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isExpanded}
        aria-controls={`spell-details-${spell.id}`}
        onClick={() => onToggle?.(spell.id)}
        className="absolute inset-0 z-0 h-full w-full rounded-xl bg-transparent outline-none"
      >
        <span className="sr-only">
          {isExpanded ? displayValues.collapseLabel : displayValues.expandLabel} {spell.name}
        </span>
      </button>

      {openLayer}
      {isExpanded && border?.layers()}

      <div className="pointer-events-none relative z-10 flex h-full flex-col">
        <SpellHeader
          spell={spell}
          isExpanded={isExpanded}
          mainIcon={mainIcon}
          icon={icon}
          displayValues={displayValues}
          isLearned={isLearned}
          showLevel={showLevel}
          action={quickAction}
          textVeil={effect && isExpanded ? effectTextVeil : undefined}
        />

        {/* Expandable Content with Grid Transition */}
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
            isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          {/* inert while collapsed: hidden content can't take focus or be read. */}
          {/* With an effect, the room the rules text's backdrop reaches into (it would be clipped) */}
          <div className={cn('overflow-hidden', effect && '-mx-3 px-3')} inert={!isExpanded}>
            <div className="flex flex-col gap-4 pt-4">
              {effect ? (
                // A backdrop for the rules text, so the effect never gets in the way of reading it;
                // the negative margin keeps the text in line with the header
                <div
                  data-grimoire-backdrop=""
                  className={cn(effectTextBackdrop, '-mx-3 px-3 py-2.5')}
                >
                  <SpellDetails spell={spell} castingTime={displayValues.castingTime} />
                </div>
              ) : (
                <SpellDetails spell={spell} castingTime={displayValues.castingTime} />
              )}

              <SpellChipsRow spell={spell} displayValues={displayValues} />

              {!onLearnSpell && onForgetSpell && (
                <div className="pointer-events-auto">
                  <SpellActions
                    spell={spell}
                    onForgetSpell={onForgetSpell}
                    pending={pending}
                    displayValues={displayValues}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
});

/**
 * Mounts its children once the next frame is painted. The Grimoire effect's drawing (SVG markup,
 * up to ~50 KB) parsed in the click's own frame made that frame pass 50 ms on a slow phone; one
 * frame later the card has already opened, and the effect enters with a fade, so the wait doesn't
 * show. Only this wrapper re-renders, not the card.
 */
function AfterNextFrame({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // The first callback runs before the opening frame is painted; the second, in the next one
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return ready ? children : null;
}

/**
 * Thematic background, only on the open card and faded out before the description, so the
 * rules text sits on a plain surface.
 */
const SpellVFX = React.memo(({ mainIcon, spell }: { mainIcon: string; spell: Spell }) => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 z-0 [mask-image:linear-gradient(to_bottom,black,transparent_45%)] opacity-50"
  >
    <SpellBackground spell={spell} />
    <div className="absolute -top-6 -right-6 opacity-10">
      <AppIcon variant="game" name={mainIcon} size={128} strokeWidth={1} />
    </div>
  </div>
));
SpellVFX.displayName = 'SpellVFX';
