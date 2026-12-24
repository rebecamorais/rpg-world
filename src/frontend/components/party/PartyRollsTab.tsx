'use client';

import { useTranslations } from 'next-intl';

import { CharacterPortrait } from '@frontend/components/character/CharacterPortrait';
import { FreeRoller } from '@frontend/components/character/battle/dnd5e/FreeRoller';
import { useRollLabel } from '@frontend/components/character/battle/dnd5e/useRollLabel';
import { HiddenToggle } from '@frontend/components/rolls/HiddenToggle';
import { RollModePicker } from '@frontend/components/rolls/RollModePicker';
import { RollPanel } from '@frontend/components/rolls/RollPanel';
import { RollPresentationPicker } from '@frontend/components/rolls/RollPresentationPicker';
import { useRollSession } from '@frontend/components/rolls/RollSession';
import { RollTargetNotices } from '@frontend/components/rolls/RollTargetPicker';
import type { RollPress, RollRequest } from '@frontend/components/rolls/roll-request';
import { LoadError } from '@frontend/components/shared/LoadError';
import AppLink from '@frontend/demo/AppLink';
import { useCharacters } from '@frontend/hooks/useCharacters';
import { useHiddenRolls } from '@frontend/hooks/useHiddenRolls';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { useParty } from '@frontend/hooks/useParty';
import { askRoll } from '@frontend/lib/rolls/ask-roll';
import { rollFreeHere } from '@frontend/lib/rolls/free-roll';

import { DEFAULT_SYSTEM } from '@shared/systems/registry';
import { sheetHref } from '@shared/systems/sheet-href';

import { usePartyLive } from './party-live';

/** A free formula here has no sheet behind it, so nothing to name. */
const NO_TAGS: readonly string[] = [];

interface Sheet {
  id: string;
  name: string;
  avatarUrl?: string | null;
  class?: string | null;
  href: string;
}

/** The way to roll by a character: its own Battle, already set to this party. */
function Sheets({ id, title, sheets }: { id: string; title: string; sheets: Sheet[] }) {
  if (sheets.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h3 id={id} className="font-sans text-sm font-semibold">
        {title}
      </h3>
      <ul className="grid grid-cols-1 gap-2 min-[22rem]:grid-cols-2 xl:grid-cols-3">
        {sheets.map((sheet) => (
          <li key={sheet.id}>
            <AppLink
              href={sheet.href}
              className="focus-ring border-border bg-card hover:border-character-flare flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 transition-colors"
            >
              <CharacterPortrait
                avatarUrl={sheet.avatarUrl ?? null}
                characterClass={sheet.class ?? undefined}
                className="size-9 shrink-0"
              />
              <span className="min-w-0 text-sm font-semibold wrap-anywhere">{sheet.name}</span>
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The GM's rolls at the table (rolls design, section 12): free dice, to the party or hidden, and
 * the Battle of each character they may roll by. The server rolls; a hidden roll comes back only
 * here, and its total can be revealed from the panel.
 */
export function PartyRollsTab({ partyId }: { partyId: string }) {
  const t = useTranslations('parties.rolls');
  const tTarget = useTranslations('rolls.target');
  const tPanel = useTranslations('rolls.panel');
  const { party } = useParty(partyId);
  const sheets = useCharacters('npc');
  const { characters: npcs } = sheets;
  const tCombat = useTranslations('combat');
  const npcLoad = useLoadFailure({
    failed: sheets.failed,
    loaded: !sheets.failed && !sheets.isLoading && !sheets.isFetching,
    isFetching: sheets.isFetching,
    refetch: sheets.refetch,
  });
  const { hidden, setHidden } = useHiddenRolls(partyId);
  const session = useRollSession();
  const labelOf = useRollLabel();
  const live = usePartyLive();
  if (!party || party.role !== 'gm') return null;

  const { state, mode, who } = session;
  const roll = (press: RollPress) => {
    const request: RollRequest = {
      ...press,
      mode: press.mode ?? mode,
      ...(press.mode === undefined && mode !== 'normal' && { spentMode: mode }),
      party: { id: party.id, name: party.name },
      ...(hidden && { hidden: true }),
    };
    session.roll(request, (requestId) =>
      askRoll(
        {
          target: `party:${party.id}`,
          what: request.what,
          mode: request.mode,
          ...(request.hidden && { hidden: true }),
        },
        requestId,
        who,
      ),
    );
  };

  const players = party.roster.map((character) => ({
    id: character.characterId,
    name: character.name,
    avatarUrl: character.avatarUrl,
    class: character.class,
    href: `/parties/${party.id}/characters/${character.characterId}/battle`,
  }));
  const mine = npcs.map((npc) => ({
    id: npc.id,
    name: npc.name,
    avatarUrl: npc.avatarUrl,
    class: npc.class,
    href: `${sheetHref(DEFAULT_SYSTEM, npc.id)}/battle?party=${party.id}`,
  }));

  const showSheets = npcLoad.failed || players.length + mine.length !== 0;

  return (
    <div
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]"
      data-testid="party-rolls"
    >
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-labelledby="party-dice" className="flex flex-col gap-3">
          <h2 id="party-dice" className="text-heading">
            {t('dice')}
          </h2>
          <RollModePicker value={mode} onChange={session.setMode} />
          <FreeRoller
            tags={NO_TAGS}
            roller={{
              roll,
              pending: state.phase === 'rolling' ? state.request.what : null,
              mode,
              party: party.name,
              hidden,
            }}
          />
        </section>
        {showSheets && (
          <section aria-labelledby="party-roll-as" className="flex flex-col gap-3">
            <h2 id="party-roll-as" className="text-heading">
              {t('rollAs')}
            </h2>
            <Sheets id="party-roll-players" title={t('players')} sheets={players} />
            <Sheets id="party-roll-npcs" title={t('npcs')} sheets={mine} />
            {npcLoad.failed && <LoadError title={tCombat('enemySheetsLoadError')} load={npcLoad} />}
          </section>
        )}
        <RollPresentationPicker look={session.look} stage={session.stage} />
      </div>

      <RollPanel
        session={session}
        partyId={party.id}
        header={
          <p className="flex min-h-8 min-w-0 items-center text-sm" data-testid="roll-target">
            <span className="truncate">
              <span className="text-muted-foreground">{tTarget('legend')}</span>{' '}
              <span className="font-semibold">{party.name}</span>
            </span>
          </p>
        }
        notices={
          <>
            <HiddenToggle hidden={hidden} onChange={setHidden} />
            <RollTargetNotices toParty live={live} removedFrom={null} />
          </>
        }
        labelOf={labelOf}
        idleHint={tPanel('idleDice')}
        onRollHere={(request) =>
          session.roll(request, async () => rollFreeHere(request.what, request.mode, who), {
            deliberate: true,
            local: true,
          })
        }
      />
    </div>
  );
}
