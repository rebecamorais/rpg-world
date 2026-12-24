'use client';

import { useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';

import { usePactSlots } from '@frontend/components/character/magic-system/dnd5e/usePactSlots';
import { useResourceBoxes } from '@frontend/components/character/resources/useResourceBoxes';
import { useSheetTabs } from '@frontend/components/character/sheet/useSheetTabs';
import { HiddenToggle } from '@frontend/components/rolls/HiddenToggle';
import { RollModePicker } from '@frontend/components/rolls/RollModePicker';
import { RollPanel } from '@frontend/components/rolls/RollPanel';
import { RollPresentationPicker } from '@frontend/components/rolls/RollPresentationPicker';
import { useRollSession } from '@frontend/components/rolls/RollSession';
import { RollTargetNotices, RollTargetPicker } from '@frontend/components/rolls/RollTargetPicker';
import type { RollPress, RollRequest, Roller } from '@frontend/components/rolls/roll-request';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@frontend/components/ui/tabs';
import { useCharacterMeta, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useDemo } from '@frontend/demo/DemoContext';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { characterTheme } from '@frontend/lib/color-utils';
import { rollTargetsQueryKey } from '@frontend/lib/query-keys';
import { askRoll } from '@frontend/lib/rolls/ask-roll';
import type { RollAnswer } from '@frontend/lib/rolls/roll-controller';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';
import { CharacterTab } from '@frontend/types/character-sheet';

import { SheetRollError } from '@shared/systems/dnd5e/dice/sheet-roll';
import { arcanumFor, sheetMagicSystem } from '@shared/systems/dnd5e/pact-slots';

import { ApplyInitiative } from '../ApplyInitiative';
import { BattleVitals } from '../BattleVitals';
import { useBattleTarget } from '../useBattleTarget';
import { usePartyRolls } from '../usePartyRolls';
import { ActionCards, DamageNext, useActionName } from './ActionCards';
import { CheckTiles, SaveTiles } from './CheckTiles';
import { FreeRoller } from './FreeRoller';
import { SpellCards } from './SpellCards';
import { useRollLabel } from './useRollLabel';
import { useSheetRolls } from './useSheetRolls';

const GROUPS = ['attacks', 'spells', 'saves', 'checks', 'dice'] as const;
type Group = (typeof GROUPS)[number];

/**
 * The Battle tab: what the moment asks for, one group at a time, each number rolled by pressing
 * it, and one panel for what came of it. The server rolls on the saved sheet; this tab only asks.
 * In the demo, and when there was no answer and the person asks, the roll is made here, marked as
 * local. The sheet's numbers are read only.
 */
export function BattleView() {
  const t = useTranslations('rolls');
  const { id } = useCharacterMeta();
  const { isDemo } = useDemo();
  const { readOnly } = useSheetSource(id);
  const tabs = useSheetTabs(id);
  const inventoryHref = tabs.find((tab) => tab.id === CharacterTab.INVENTORY)?.href;
  const spellsHref = tabs.find((tab) => tab.id === CharacterTab.SPELLS)?.href;
  const character = useLoadedCharacter();
  const queryClient = useQueryClient();
  const session = useRollSession();
  // The group the person opened; the spells are read only once theirs is
  const [picked, setPicked] = useState<Group | null>(null);
  const sheet = useSheetRolls(id, { spells: picked === 'spells' });
  // After a retry, whose button is gone: the open group's tab, not the page's top
  const groupsRef = useRef<HTMLDivElement>(null);
  const focusGroup = () =>
    groupsRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  const spellsLoad = useLoadFailure({
    failed: sheet.spellbook.failed,
    loaded: sheet.spellsReady,
    isFetching: sheet.spellbook.isFetching,
    refetch: sheet.spellbook.refetch,
    onRecover: focusGroup,
  });
  const attacksLoad = useLoadFailure({
    failed: sheet.backpack.failed,
    loaded: sheet.ready,
    isFetching: sheet.backpack.isFetching,
    refetch: sheet.backpack.refetch,
    onRecover: focusGroup,
  });
  const { pact } = usePactSlots();
  const { all: boxes, content: classContent } = useResourceBoxes();
  /** The Mystic Arcanum of a spell level, as the sheet has it; `left` is null before it is gained. */
  const arcanumOf = (level: number) => {
    const arcanum = pact && arcanumFor(classContent, level);
    if (!arcanum) return null;
    const box = boxes.find(({ key }) => key === arcanum.key);
    const max = box?.max ?? 0;
    return { ...arcanum, max, left: box ? max - box.used : null };
  };
  const labelOf = useRollLabel();
  const nameOf = useActionName();
  const target = useBattleTarget(id);
  const { live } = usePartyRolls({
    partyId: target.party?.id ?? null,
    listed: target.listed,
    characterId: id,
    session,
  });
  const { state, mode, marks } = session;

  // A sheet with nothing to attack with opens on its checks
  const group = picked ?? (sheet.ready && sheet.actions.length === 0 ? 'checks' : 'attacks');

  /** Rolls in this browser, with the same rules. */
  const here = async (request: RollRequest): Promise<RollAnswer<HistoryEntry>> => {
    try {
      const local = sheet.rollLocal(request.what, request.mode);
      return {
        status: 'done',
        roll: { ...local, at: Date.now(), origin: 'own', who: session.who, characterId: id },
      };
    } catch (error) {
      if (!(error instanceof SheetRollError)) throw error;
      return { status: 'refused', code: `roll_error_${error.code.replaceAll('-', '_')}` };
    }
  };

  const official = async (request: RollRequest, requestId: string) => {
    const answer = await askRoll(
      {
        characterId: id,
        target: request.party ? `party:${request.party.id}` : 'self',
        what: request.what,
        mode: request.mode,
        ...(request.hidden && { hidden: true }),
      },
      requestId,
      session.who,
    );
    // The person may have left the party
    if (answer.status === 'refused' && answer.code === 'roll_error_forbidden') {
      void queryClient.invalidateQueries({ queryKey: rollTargetsQueryKey(id) });
    }
    return answer;
  };

  const roll = (press: RollPress) => {
    const request: RollRequest = {
      ...press,
      mode: press.mode ?? mode,
      ...(press.mode === undefined && mode !== 'normal' && { spentMode: mode }),
      foundMark: press.actionId !== undefined && marks.marked.has(press.actionId),
      party: target.party,
      ...(target.hidden && { hidden: true }),
      combatParty: target.combatParty,
    };
    session.roll(request, (requestId) => (isDemo ? here(request) : official(request, requestId)), {
      local: isDemo,
    });
  };

  const roller: Roller = {
    roll,
    pending: state.phase === 'rolling' ? state.request.what : null,
    mode,
    party: target.party?.name ?? null,
    hidden: target.hidden,
  };

  const next = (request: RollRequest, rolled: HistoryEntry) => {
    if (request.what === 'initiative' && request.combatParty && !rolled.local) {
      return (
        <ApplyInitiative partyId={request.combatParty} characterId={id} total={rolled.total} />
      );
    }
    const action = sheet.actions.find(({ id: actionId }) => actionId === request.actionId);
    if (rolled.type !== 'attack' || !action) return null;
    return (
      <DamageNext
        lines={sheet.damageOf(action)}
        title={t('what.damageOf', { name: nameOf(action, sheet.itemOf(action.itemRef)) })}
        actionId={action.id}
        critical={marks.marked.has(action.id)}
        roller={roller}
      />
    );
  };

  return (
    <div
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
      data-testid="battle"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <BattleVitals roller={roller} />
        <Tabs
          value={group}
          onValueChange={(value) => setPicked(value as Group)}
          className="flex flex-col gap-3"
        >
          <TabsList
            ref={groupsRef}
            className="grid h-12 w-full grid-cols-5"
            aria-label={t('battle.groups')}
          >
            {GROUPS.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                // Five tabs share the width: under 360px the labels are 12px, or "Attacks" and "Ataques" are cut
                className="h-10 min-w-0 px-0.5 max-[359px]:text-xs sm:px-1"
              >
                <span className="truncate">{t(`battle.groupNames.${value}`)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <RollModePicker value={mode} onChange={session.setMode} />
          <TabsContent value="attacks" className="mt-0">
            <ActionCards
              ready={sheet.ready}
              load={attacksLoad}
              actions={sheet.actions}
              itemOf={sheet.itemOf}
              attackBonusOf={sheet.attackBonusOf}
              damageOf={sheet.damageOf}
              roller={roller}
              critical={marks.marked}
              onCriticalChange={marks.set}
              inventoryHref={readOnly ? undefined : inventoryHref}
            />
          </TabsContent>
          <TabsContent value="spells" className="mt-0">
            <SpellCards
              casting={sheet.casting}
              spells={sheet.sheetSpells}
              ready={sheet.spellsReady}
              load={spellsLoad}
              castingLoading={sheet.castingLoading}
              castingFailed={sheet.castingFailed}
              system={sheetMagicSystem(character, pact)}
              pact={pact}
              arcanumOf={arcanumOf}
              slots={character.spellSlots ?? {}}
              roller={roller}
              spellsHref={readOnly ? undefined : spellsHref}
              rolls={{
                castLevelsOf: sheet.castLevelsOf,
                spellAt: sheet.spellAt,
                characterLevel: sheet.characterLevel,
                critical: marks.marked,
                onCriticalChange: marks.set,
              }}
            />
          </TabsContent>
          <TabsContent value="saves" className="mt-0">
            <SaveTiles display={sheet.display} roller={roller} />
          </TabsContent>
          <TabsContent value="checks" className="mt-0">
            <CheckTiles display={sheet.display} roller={roller} />
          </TabsContent>
          <TabsContent value="dice" className="mt-0 flex flex-col gap-6">
            <FreeRoller roller={roller} />
            <RollPresentationPicker look={session.look} stage={session.stage} />
          </TabsContent>
        </Tabs>
      </div>

      <RollPanel
        session={session}
        partyId={target.party?.id ?? null}
        header={
          isDemo ? (
            <p className="text-muted-foreground text-sm">{t('battle.demoLocal')}</p>
          ) : (
            <RollTargetPicker
              targets={target.targets}
              value={target.value}
              onChange={target.choose}
              suggestion={target.suggestion}
            />
          )
        }
        notices={
          <>
            {target.canHide && <HiddenToggle hidden={target.hidden} onChange={target.setHidden} />}
            <RollTargetNotices
              toParty={target.party !== null}
              live={live}
              removedFrom={target.removedFrom}
            />
          </>
        }
        accent={characterTheme(character.accentColor).style}
        labelOf={(entry) => labelOf(entry, sheet.itemOf, sheet.spellName)}
        next={next}
        onRollHere={(request) =>
          session.roll(request, () => here(request), {
            deliberate: true,
            local: true,
          })
        }
      />
    </div>
  );
}
