'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useTranslations } from 'next-intl';

import { usePreloadArt } from '@frontend/components/grimoire/card-effect/art-loader';
import { Button } from '@frontend/components/ui/button';
import { EmptyState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { GRIMOIRE_IN_SPELLBOOK } from '@frontend/constants/grimoire-effects';
import type { CharacterSpell } from '@frontend/hooks/useCharacterSpells';
import { UNKNOWN_LEVEL, listedLevel } from '@frontend/lib/spell-level';
import { NO_SPELLBOOK_FILTERS, filterSpellbook } from '@frontend/lib/spellbook-filter';
import { cn } from '@frontend/lib/utils';

import { SpellbookFilterBar } from './SpellbookFilterBar';
import { SpellCard } from './spell-card/SpellCard';
import { spellGrimoireOf } from './spell-card/spell-grimoire';

interface SpellbookProps {
  characterSpells: CharacterSpell[];
  /** Whose spellbook it is; the cards only wait on that character's writes. */
  characterId?: string;
  onForgetSpell?: (id: string) => void;
  onTogglePrepared?: (id: string, isPrepared: boolean) => void;
  /** Opens the spell search; offered when the spellbook is empty. */
  onAddSpell?: () => void;
}

const sectionId = (level: number) => `spell-level-${level}`;

/** Room for a jump that stops a few pixels off (rounding, a smooth scroll cut short). */
const LANDING_SLACK = 8;

/**
 * Where a jump from the index leaves a section's top: the page's scroll padding (the sticky bars,
 * globals.css) plus the section's scroll margin. Read from the styles, as both change by breakpoint.
 */
function landingLine(section: HTMLElement) {
  const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const margin = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
  return padding + margin + LANDING_SLACK;
}

/**
 * The level whose section is at the top of the viewport, for the index highlight: the last one, in
 * page order, whose top has reached the line where a jump leaves it. Not "the last one crossing the
 * upper part of the screen": after a jump to a short level, the next one starts there too and would
 * win. The observer watches a 1px band on that line, so it calls back whenever a section's top or
 * bottom crosses it; the callback then measures every section, not only the ones that changed.
 */
function useLevelInView(levels: number[]) {
  const [inView, setInView] = useState<number | null>(null);
  // The band is in pixels from the viewport's top and bottom: a resize redraws it
  const [viewportVersion, setViewportVersion] = useState(0);

  useEffect(() => {
    const onResize = () => setViewportVersion((version) => version + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    // `levels` is in page order, so these are too
    const sections = levels
      .map((level) => document.getElementById(sectionId(level)))
      .filter((section): section is HTMLElement => section !== null);
    if (sections.length === 0) return;

    const height = window.innerHeight;
    const line = Math.min(Math.max(landingLine(sections[0]), 0), Math.max(height - 1, 0));
    const observer = new IntersectionObserver(
      () => {
        let current = levels[0];
        for (const section of sections) {
          if (section.getBoundingClientRect().top <= line) current = Number(section.dataset.level);
        }
        setInView(current);
      },
      { rootMargin: `${-line}px 0px ${-Math.max(height - line - 1, 0)}px 0px` },
    );
    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [levels, viewportVersion]);

  return inView ?? levels[0];
}

export function Spellbook({
  characterSpells,
  characterId,
  onForgetSpell,
  onTogglePrepared,
  onAddSpell,
}: SpellbookProps) {
  const t = useTranslations('characters');
  const tDrawer = useTranslations('spellsDrawer');
  const tFilters = useTranslations('characters.spellbookFilters');
  const [expandedSpellId, setExpandedSpellId] = useState<string | null>(null);
  const [filters, setFilters] = useState(NO_SPELLBOOK_FILTERS);
  const clearFilters = useCallback(() => setFilters(NO_SPELLBOOK_FILTERS), []);
  // The drawings an open card wears come as their own chunk, ahead of the first tap
  usePreloadArt(GRIMOIRE_IN_SPELLBOOK && (characterSpells?.length ?? 0) > 0);

  // The list comes whole, so the filters run here, and the index counts what is left
  const visibleSpells = useMemo(
    () => filterSpellbook(characterSpells ?? [], filters),
    [characterSpells, filters],
  );
  const isFiltering = visibleSpells.length !== (characterSpells?.length ?? 0);

  // Group and sort spells by level
  const spellsByLevel = useMemo(() => {
    const grouped = visibleSpells.reduce(
      (acc, spell) => {
        const level = listedLevel(spell);
        if (!acc[level]) acc[level] = [];
        acc[level].push(spell);
        return acc;
      },
      {} as Record<number, CharacterSpell[]>,
    );

    // Pre-sort each level to avoid sorting in render
    Object.values(grouped).forEach((list) => {
      list.sort((a, b) => {
        if (a.isPrepared && !b.isPrepared) return -1;
        if (!a.isPrepared && b.isPrepared) return 1;
        return a.name.localeCompare(b.name);
      });
    });

    return grouped;
  }, [visibleSpells]);

  const levels = useMemo(
    () =>
      Object.keys(spellsByLevel)
        .map(Number)
        .sort((a, b) => a - b),
    [spellsByLevel],
  );

  const levelInView = useLevelInView(levels);

  const toggleExpand = useCallback((id: string) => {
    setExpandedSpellId((prev) => (prev === id ? null : id));
  }, []);

  if (!characterSpells || characterSpells.length === 0) {
    return (
      <EmptyState
        icon="BookOpen"
        title={tDrawer('emptyState')}
        // Without a way to add (a read-only sheet), "search and add" asks for what can't be done
        description={onAddSpell ? tDrawer('emptyStateHint') : undefined}
        action={
          onAddSpell && (
            <Button onClick={onAddSpell}>
              <AppIcon name="Plus" size={16} aria-hidden="true" />
              {t('spells.addBtn')}
            </Button>
          )
        }
      />
    );
  }

  const levelTitle = (level: number) => {
    if (level === UNKNOWN_LEVEL) return t('levelUnknown');
    return level === 0 ? t('cantrips') : t('levelSpells', { level });
  };
  const levelShortcut = (level: number) =>
    level === 0 || level === UNKNOWN_LEVEL ? levelTitle(level) : t('levelName', { level });

  return (
    <div className="flex flex-col gap-6">
      <SpellbookFilterBar
        spells={characterSpells}
        filters={filters}
        onChange={setFilters}
        onClear={clearFilters}
      />
      <p role="status" className="sr-only">
        {isFiltering &&
          tFilters('showing', { shown: visibleSpells.length, total: characterSpells.length })}
      </p>

      {levels.length === 0 ? (
        <EmptyState
          icon="Search"
          title={tFilters('noMatchTitle')}
          description={tFilters('noMatchDescription')}
          action={
            <Button variant="outline" onClick={clearFilters}>
              {tFilters('clear')}
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-8">
          {/* Index: shortcuts to each level. A sticky chip row on phones, a sidebar on desktop */}
          <nav
            aria-label={t('spellbookIndex')}
            data-scroll-pad="spell-index"
            className="bg-sidebar sticky top-[var(--sticky-top,0px)] z-20 -mx-4 px-4 py-2 sm:-mx-6 sm:px-6 md:top-[calc(var(--sticky-top,0px)+1.5rem)] md:mx-0 md:w-48 md:shrink-0 md:bg-transparent md:p-0"
          >
            <p className="text-label text-muted-foreground mb-3 hidden md:block">
              {t('spellbookIndex')}
            </p>
            <ul className="flex gap-2 overflow-x-auto md:flex-col md:gap-1 md:overflow-visible">
              {levels.map((level) => {
                const isCurrent = level === levelInView;
                return (
                  <li key={level} className="shrink-0">
                    <a
                      href={`#${sectionId(level)}`}
                      aria-current={isCurrent ? 'location' : undefined}
                      className={cn(
                        'focus-ring flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors md:border-transparent md:py-2',
                        isCurrent
                          ? 'border-character-muted bg-character-surface text-character-flare'
                          : 'border-border text-muted-foreground hover:bg-muted/30 hover:text-foreground',
                      )}
                    >
                      {levelShortcut(level)}
                      <span className="bg-muted-foreground/10 ml-auto min-w-5 rounded-full px-1.5 text-center font-mono text-xs">
                        {spellsByLevel[level].length}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Every level in one list, so the whole spellbook is one scroll away */}
          <div className="flex min-w-0 flex-1 flex-col gap-8">
            {levels.map((level) => (
              <section
                key={level}
                id={sectionId(level)}
                data-level={level}
                aria-labelledby={`${sectionId(level)}-title`}
                className="scroll-mt-16 md:scroll-mt-6"
              >
                <header className="bg-sidebar border-border mb-4 flex items-center justify-between gap-4 border-b py-3 md:sticky md:top-[var(--sticky-top,0px)] md:z-10">
                  <h2 id={`${sectionId(level)}-title`} className="text-title text-foreground">
                    {levelTitle(level)}
                  </h2>
                  <span className="text-label text-muted-foreground">
                    {t('spellCount', { count: spellsByLevel[level].length })}
                  </span>
                </header>

                <div className="grid grid-cols-1 gap-4">
                  {spellsByLevel[level].map((spell) => (
                    <SpellCard
                      key={spell.id}
                      spell={spell}
                      characterId={characterId}
                      isExpanded={expandedSpellId === spell.id}
                      onToggle={toggleExpand}
                      onForgetSpell={onForgetSpell}
                      onTogglePrepared={onTogglePrepared}
                      {...spellGrimoireOf(spell)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
