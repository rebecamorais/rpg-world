'use client';

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { CharacterPortrait } from '@frontend/components/character/CharacterPortrait';
import { ConditionBadge } from '@frontend/components/content/ConditionBadge';
import { Button } from '@frontend/components/ui/button';
import { HealthBar } from '@frontend/components/ui/health-bar';
import { AppIcon } from '@frontend/components/ui/icon';
import AppLink from '@frontend/demo/AppLink';
import { characterTheme } from '@frontend/lib/color-utils';
import { cn } from '@frontend/lib/utils';

import type { ActiveCondition, GmRow } from '@backend/contexts/combat/domain/Encounter';
import type { ParticipantPatch } from '@backend/contexts/combat/domain/repository/combat.repo';

import type { Edition } from '@shared/systems/dnd5e/content/editions';
import { DEFAULT_SYSTEM } from '@shared/systems/registry';
import { sheetHref } from '@shared/systems/sheet-href';

import { CollapsedDeadRow } from './CollapsedDeadRow';
import { CombatRowDetails } from './CombatRowDetails';
import { RowStatus } from './RowStatus';
import { OwnerOrSideBadge } from './SideBadge';
import { ZoomablePortrait } from './ZoomablePortrait';

/** An npc (enemy or ally) opens the GM's own sheet; a player's, the read-only one of the party. */
const sheetHrefOf = (partyId: string, row: GmRow) =>
  row.side !== 'player'
    ? `${sheetHref(DEFAULT_SYSTEM, row.characterId)}?party=${partyId}`
    : `/parties/${partyId}/characters/${row.characterId}`;

/**
 * A participant in the GM's initiative tracker. Closed, it only reads; every edit lives in the
 * open part (`CombatRowDetails`). While someone else plays (`waiting`), it fades back.
 */
export function CombatRow({
  partyId,
  row,
  currentId,
  waiting = false,
  edition,
  swapWith,
  onSwap,
  onChange,
  onRemove,
  onConditionsChange,
  detailsInline = true,
  selected = false,
  onSelect,
}: {
  partyId: string;
  row: GmRow;
  /** Whose turn it is: a row kept open while the GM typed in it closes on the turn after. */
  currentId: string | null;
  waiting?: boolean;
  edition: Edition;
  swapWith: { participantId: string; name: string }[];
  onSwap: (participantId: string) => void;
  onChange: (patch: ParticipantPatch) => void;
  onRemove: () => void;
  onConditionsChange: (conditions: ActiveCondition[]) => void;
  /**
   * Phones: the row opens in place. Larger screens: the edits live in a panel beside the list,
   * so the row only picks itself (`onSelect`) and shows it is the one there (`selected`).
   */
  detailsInline?: boolean;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const t = useTranslations('combat');
  // An npc (enemy or ally) has its own HP in the combat and opens the GM's own sheet
  const isNpc = row.side !== 'player';
  const sheetHref = sheetHrefOf(partyId, row);
  const theme = characterTheme(row.accentColor);

  // A number field in the row has the focus. It saves on leaving the field, and hiding it would
  // save half a number: the turn moving meanwhile keeps the row open (like the panel beside the list)
  const [typing, setTyping] = useState(false);
  const item = useRef<HTMLLIElement>(null);
  // A field that goes away (its value changed on another device, the window got wider) never tells
  // it lost the focus
  useLayoutEffect(() => {
    if (typing && !item.current?.contains(document.activeElement)) setTyping(false);
  }, [typing, row, detailsInline]);
  // The GM's choice holds until the turn comes or goes; then the row follows the turn again. Kept
  // open by the typing, it follows again on the next turn, whoever's it is
  const [opened, setOpened] = useState<boolean | 'typing' | null>(null);
  const [turnSeen, setTurnSeen] = useState(currentId);
  if (turnSeen !== currentId) {
    const cameOrWent = turnSeen === row.participantId || currentId === row.participantId;
    setTurnSeen(currentId);
    if (cameOrWent || opened === 'typing') setOpened(typing ? 'typing' : null);
  }
  const expanded = detailsInline ? Boolean(opened ?? row.isCurrent) : selected;
  // Only the art fades (never the text, so contrast holds); it returns on hover, focus or opening
  const faded = waiting && !expanded;
  const fadedArt =
    'opacity-60 grayscale transition-[opacity,filter] duration-300 group-focus-within:opacity-100 group-focus-within:grayscale-0 group-hover:opacity-100 group-hover:grayscale-0';
  const toggle = () => (detailsInline ? setOpened(!expanded) : onSelect?.());
  const detailsId = `combat-details-${row.participantId}`;
  const down = isNpc && row.hp.current === 0;
  // A death the players know of is a thin line, like in their list, until the GM opens it
  const collapsed = isNpc && row.fate === 'dead' && row.deathRevealed && !opened;

  if (collapsed) return <CollapsedDeadRow row={row} onExpand={() => setOpened(true)} />;

  return (
    <li
      ref={item}
      aria-current={row.isCurrent ? 'true' : undefined}
      onFocus={({ target, currentTarget }) => {
        // The focus of a dialog opened from here bubbles too, though it is elsewhere in the page
        if (!currentTarget.contains(target)) return;
        if (target instanceof HTMLInputElement && target.type === 'number') setTyping(true);
      }}
      onBlur={() => setTyping(false)}
      // A click on the closed part toggles (the chevron is the keyboard way); nothing in the open
      // part does, nor in its dialogs and selects, portals whose clicks still bubble here
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (!event.currentTarget.contains(target)) return;
        if (target.closest('[data-row-details], a, button, input')) return;
        toggle();
      }}
      // The turn's glow and border take the character's color too
      style={{ ...theme.style, '--primary': 'var(--character-fill)' } as CSSProperties}
      className={cn(
        theme.className,
        'group bg-card/60 border-character-muted relative flex cursor-pointer flex-col gap-3 overflow-hidden rounded-xl border p-3',
        row.isCurrent && 'border-primary animate-turn-glow',
        !detailsInline && selected && !row.isCurrent && 'border-foreground/40',
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          'bg-character absolute top-0 left-0 h-1 w-full opacity-80',
          faded && fadedArt,
        )}
      />

      {/* Phones: the HP goes to a second line under the name, so no fixed column beside it
          squeezes the name. From sm, it is a column of its own between the name and the chevron */}
      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[auto_auto_minmax(0,1fr)_7rem_auto]">
        <span className="text-foreground row-span-2 w-7 shrink-0 text-center font-mono text-lg font-bold tabular-nums sm:row-span-1">
          <span className="sr-only">{t('initiative')} </span>
          {row.initiative ?? '—'}
        </span>

        <ZoomablePortrait
          src={row.avatarUrl}
          name={row.name}
          className={cn(
            'row-span-2 size-11 sm:row-span-1 sm:size-12',
            down ? 'opacity-60 grayscale' : faded && fadedArt,
          )}
        >
          <CharacterPortrait
            avatarUrl={row.avatarUrl}
            characterClass={row.class}
            className="size-full rounded-lg"
          />
        </ZoomablePortrait>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* The sheet opens in a new tab: the combat stays where it was */}
          <AppLink
            href={sheetHref}
            target="_blank"
            rel="noopener noreferrer"
            // The visible name first, then where it opens
            aria-label={`${row.name} ${t('newTab')}`}
            title={row.name}
            className={cn(
              // Two lines before cutting, between words: the name matters more than the space on
              // a phone, and break-words cut it mid-word ("KATHERIN/E")
              'text-title focus-ring line-clamp-2 max-w-full self-start rounded-sm break-normal hyphens-auto hover:underline',
              faded ? 'text-muted-foreground' : 'text-character-flare',
            )}
          >
            {row.name}
          </AppLink>
          {/* On touch screens the gap keeps each condition badge's touch area apart */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pointer-coarse:gap-3">
            <OwnerOrSideBadge side={row.side} ownerUsername={row.ownerUsername} />
            <RowStatus row={row} />
            {row.isCurrent && (
              <span className="text-label text-character-flare bg-character-surface rounded-full px-2 py-0.5 whitespace-nowrap">
                {t('currentTurn')}
              </span>
            )}
            {row.conditions.map((condition) => (
              <ConditionBadge
                key={condition.key}
                conditionKey={condition.key}
                level={condition.level}
                defaultEdition={edition}
              />
            ))}
          </div>
        </div>

        <div className="col-start-3 row-start-2 flex min-w-0 items-center gap-2 sm:col-start-4 sm:row-start-1 sm:flex-col sm:items-end sm:gap-1">
          <span className="text-foreground shrink-0 font-mono text-sm font-bold whitespace-nowrap tabular-nums">
            {/* Without it a screen reader only says "12 / 20" */}
            <span className="sr-only">{t('hp')} </span>
            {`${row.hp.current} / ${row.hp.max}`}
            {row.hp.temp > 0 && <span className="text-warning-flare"> +{row.hp.temp}</span>}
          </span>
          <HealthBar
            current={row.hp.current}
            max={row.hp.max}
            temp={row.hp.temp}
            aria-hidden="true"
          />
        </div>

        <Button
          variant="ghost"
          size="icon"
          aria-label={t('detailsOf', { name: row.name })}
          {...(detailsInline
            ? { 'aria-expanded': expanded, 'aria-controls': detailsId }
            : { 'aria-pressed': selected })}
          onClick={toggle}
          // Where the focus goes when a row near it leaves the combat (GmCombatPanel)
          data-focus-key={row.participantId}
          className="col-start-4 row-span-2 row-start-1 shrink-0 sm:col-start-5 sm:row-span-1"
        >
          <AppIcon
            name="ChevronRight"
            size={16}
            aria-hidden="true"
            className={cn('transition-transform duration-200', expanded && 'rotate-90')}
          />
        </Button>
      </div>

      {/* A player's death saves come from their sheet: read here, never edited */}
      {row.deathSaves && !isNpc && (
        <p className="text-caption text-danger-flare">{t('deathSaves', row.deathSaves)}</p>
      )}

      {detailsInline && (
        <CombatRowDetails
          id={detailsId}
          hidden={!expanded}
          partyId={partyId}
          row={row}
          edition={edition}
          swapWith={swapWith}
          onSwap={onSwap}
          onChange={onChange}
          onRemove={onRemove}
          onConditionsChange={onConditionsChange}
        />
      )}
    </li>
  );
}
