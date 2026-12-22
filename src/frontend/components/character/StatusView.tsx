'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import CharacterHeader from '@frontend/components/character/CharacterHeader';
import { PendingChoicesNotice } from '@frontend/components/character/PendingChoicesNotice';
import {
  ResourcesRow,
  useResourcesRowVisible,
} from '@frontend/components/character/resources/ResourcesRow';
import { SheetFieldset } from '@frontend/components/character/sheet/SheetFieldset';
import AttributesSection from '@frontend/components/character/stats/AttributesSection';
import CombatStatsSection from '@frontend/components/character/stats/CombatStatsSection';
import { DeathSavesCard } from '@frontend/components/character/stats/DeathSavesCard';
import ProficienciesSection from '@frontend/components/character/stats/ProficienciesSection';
import SavingThrowsSection from '@frontend/components/character/stats/SavingThrowsSection';
import SkillsSection from '@frontend/components/character/stats/SkillsSection';
import { VitalsBar } from '@frontend/components/character/stats/VitalsBar';
import { InspirationCard } from '@frontend/components/character/stats/dnd5e/InspirationCard';
import { ErrorState } from '@frontend/components/ui/empty-state';
import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { cn } from '@frontend/lib/utils';

/**
 * The Status tab of the character sheet. Each section reads the character from
 * CharacterContext (provided by the sheet layout), so nothing is passed down from here.
 */
export default function StatusView() {
  const { id, error } = useCharacterMeta();
  const { embedded, readOnly } = useSheetSource(id);
  const t = useTranslations('characters');
  const rowVisible = useResourcesRowVisible();
  const { hpCurrent } = useLoadedCharacter();
  const down = (hpCurrent ?? 0) <= 0;
  // null on the server and while hydrating: the page then has the one-column order and CSS (`unknown`
  // below) draws the desktop, so nothing jumps when the screen is known
  const desktop = useMediaQuery('(min-width: 1024px)');
  const unknown = desktop === null;

  // Down, the death saves are the turn. On a desktop they open at the top of the side column, where
  // nothing beside them moves. On one column they come before everything, and stay there once the
  // character is healed: leaving would pull the whole page up, with the −/+ under the finger. The
  // next time the sheet opens, they are back in their place
  const [raised, setRaised] = useState(false);
  const raise = !desktop && (down || (raised && !readOnly));
  if (raise !== raised) setRaised(raise);

  // The order in the page is the order on screen, for the keyboard and the screen reader: the
  // groups move by their place in these lists (keys keep them mounted), not by CSS `order`.
  // The VitalsBar already has the hit points on phones and tablets: there the resources go first.
  // On a desktop, and in the party's panel, there is no bar
  const combat = <CombatStatsSection key="combat" />;
  const resources = rowVisible && (
    <div key="resources" className={cn(unknown && !embedded && 'lg:order-last')}>
      <ResourcesRow />
    </div>
  );
  const play = (
    <div
      key="play"
      className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-1"
      data-group="play"
    >
      {desktop || embedded ? [combat, resources] : [resources, combat]}
    </div>
  );
  const side = (
    <div
      key="side"
      className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-span-2 lg:row-start-1"
      data-group="side"
    >
      {(!raise || unknown) && (
        <div className={cn('empty:hidden', raise && 'max-lg:hidden')}>
          <DeathSavesCard down={down} />
        </div>
      )}
      <InspirationCard />
      <SavingThrowsSection />
      <AttributesSection />
    </div>
  );
  const rest = (
    <div
      key="rest"
      className="flex min-w-0 flex-col gap-6 lg:col-start-2 lg:row-start-2"
      data-group="rest"
    >
      <SkillsSection />
      <ProficienciesSection />
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorState title={t('loadErrorTitle')} description={error} />}

      {/* Phones and tablets: the hit points stay in reach while the sheet scrolls. Not inside the
          party's viewer: there the sheet is a panel, and the combat already shows the HP */}
      {!embedded && <VitalsBar />}

      {raise && (
        <div className={cn(unknown && 'lg:hidden')}>
          <SheetFieldset>
            <DeathSavesCard down={down} raised />
          </SheetFieldset>
        </div>
      )}

      <CharacterHeader />

      {/* Right under the class it comes from: the class's picks still open */}
      <PendingChoicesNotice />

      <SheetFieldset>
        {/* Desktop: two columns. The side one spans both rows, and the second row takes what is
            left, so a tall card on one side never opens a gap on the other */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
          {desktop ? [side, play, rest] : [play, side, rest]}
        </div>
      </SheetFieldset>
    </div>
  );
}
