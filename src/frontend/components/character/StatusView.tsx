'use client';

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
import { ErrorState } from '@frontend/components/ui/empty-state';
import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useSheetSource } from '@frontend/hooks/useSheetSource';

/**
 * The Status tab of the character sheet. Each section reads the character from
 * CharacterContext (provided by the sheet layout), so nothing is passed down from here.
 */
export default function StatusView() {
  const { id, error } = useCharacterMeta();
  const { embedded } = useSheetSource(id);
  const t = useTranslations('characters');
  const rowVisible = useResourcesRowVisible();
  const { hpCurrent } = useLoadedCharacter();
  // Down, the death saves are the turn: they come before everything. Only the hit points move the
  // card, never its own marks, so a mark never takes it from under the finger
  const down = (hpCurrent ?? 0) <= 0;

  return (
    <div className="flex flex-col gap-6">
      {error && <ErrorState title={t('loadErrorTitle')} description={error} />}

      {/* Phones and tablets: the hit points stay in reach while the sheet scrolls. Not inside the
          party's viewer: there the sheet is a panel, and the combat already shows the HP */}
      {!embedded && <VitalsBar />}

      {down && (
        <SheetFieldset>
          <DeathSavesCard down />
        </SheetFieldset>
      )}

      <CharacterHeader />

      {/* Right under the class it comes from: the class's picks still open */}
      <PendingChoicesNotice />

      <SheetFieldset>
        {/* Desktop: two columns that stack on their own, so a tall card on one side never opens a
            gap on the other; the hit points open the main one. Below that the columns dissolve and
            `order` interleaves the cards: what changes during play comes first. */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="contents lg:flex lg:flex-col lg:gap-6" data-column="side">
            {!down && (
              <div className="order-3 empty:hidden">
                <DeathSavesCard />
              </div>
            )}
            <div className="order-4">
              <SavingThrowsSection />
            </div>
            <div className="order-5">
              <AttributesSection />
            </div>
          </div>
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6" data-column="main">
            {/* The VitalsBar already has the hit points on phones and tablets: there the resources
                go first. On a desktop, and in the party's panel, there is no bar */}
            <div className={embedded ? 'order-1' : 'order-2 lg:order-1'}>
              <CombatStatsSection />
            </div>
            {rowVisible && (
              <div className={embedded ? 'order-2' : 'order-1 lg:order-2'}>
                <ResourcesRow />
              </div>
            )}
            <div className="order-6">
              <SkillsSection />
            </div>
            <div className="order-7">
              <ProficienciesSection />
            </div>
          </div>
        </div>
      </SheetFieldset>
    </div>
  );
}
