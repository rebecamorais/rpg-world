'use client';

import { useId, useState } from 'react';

import { useLocale, useTranslations } from 'next-intl';

import { RulesText } from '@frontend/components/content/RulesText';
import { RollTile } from '@frontend/components/rolls/RollTile';
import type { Roller } from '@frontend/components/rolls/roll-request';
import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { SelectField } from '@frontend/components/ui/select-field';
import AppLink from '@frontend/demo/AppLink';
import { UNKNOWN_LEVEL, listedLevel } from '@frontend/lib/spell-level';
import { cn } from '@frontend/lib/utils';
import type { Spell } from '@frontend/types/spells';

import { parseContentKey } from '@shared/content/content-key';
import type { Spellcasting } from '@shared/systems/dnd5e/dice/spell-roll';
import type { MagicSystem } from '@shared/systems/dnd5e/magic-system';
import type { PactSlots } from '@shared/systems/dnd5e/pact-slots';

import type { SpellAtLevel } from './useSheetRolls';

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);

type Slots = Record<string, { max: number; used: number }>;
interface Arcanum {
  name: string;
  fromLevel: number;
  max: number;
  /** Null before the class level that gives it. */
  left: number | null;
}

/** What the spell rows need to roll a spell's damage and healing (M5 of R401). */
export interface SpellRolls {
  /** The slot levels a spell of this level can be cast at; none for a cantrip. */
  castLevelsOf: (spellLevel: number) => number[];
  /** The spell's lines at a slot level (0 for a cantrip); null without `mechanics`. */
  spellAt: (key: string, slotLevel: number) => SpellAtLevel | null;
  characterLevel: number;
  /** The spells whose next damage is critical, after a critical spell attack. */
  critical: ReadonlySet<string>;
  onCriticalChange: (key: string, critical: boolean) => void;
}

const NO_ROLLS: SpellRolls = {
  castLevelsOf: () => [],
  spellAt: () => null,
  characterLevel: 1,
  critical: new Set(),
  onCriticalChange: () => undefined,
};

/**
 * The sheet's spells in the Battle (#400): its spell attack and save DC, and each spell with what
 * its served `mechanics` says (R401): the attack when it makes one, the save with the DC, and its
 * damage and healing at the slot level picked, or the character's level for a cantrip. A spell
 * without the block keeps only the spell attack, as before, and says so. Its text is always one
 * tap away. Read only, like the rest of the Battle: rolling never spends a slot (R400).
 */
export function SpellCards({
  casting,
  spells,
  ready,
  failed = false,
  castingLoading = false,
  castingFailed = false,
  system,
  slots,
  pact = null,
  arcanumOf = () => null,
  roller,
  spellsHref,
  rolls = NO_ROLLS,
}: {
  casting: Spellcasting | null;
  spells: readonly Spell[];
  /** The spells have loaded. */
  ready: boolean;
  /** The spells could not be read. */
  failed?: boolean;
  /** The class data is still on its way: "no spellcasting" can't be told yet. */
  castingLoading?: boolean;
  /** The class data could not be read: what it would give isn't known. */
  castingFailed?: boolean;
  system: MagicSystem | null;
  slots: Slots;
  /** The class's pact slots, separate from `slots` or not. */
  pact?: PactSlots | null;
  /** What a Warlock casts a spell of level 6 to 9 with: no slot. */
  arcanumOf?: (level: number) => Arcanum | null;
  roller: Roller;
  /** Where spells are learned, for whoever can edit the sheet. */
  spellsHref?: string;
  rolls?: SpellRolls;
}) {
  const t = useTranslations('rolls.battle');
  const tAttributes = useTranslations('attributes');
  const tSpells = useTranslations('characters');

  if (failed && spells.length === 0) {
    return (
      <p role="alert" className="text-danger-flare text-sm">
        {t('spellsLoadError')}
      </p>
    );
  }
  if (ready && spells.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground text-sm">{t('spellsEmpty')}</p>
        {spellsHref && (
          <Button asChild variant="outline" className="pointer-coarse:h-11">
            <AppLink href={spellsHref}>
              <AppIcon name="Sparkles" size={16} aria-hidden="true" />
              {t('spellsEmptyLink')}
            </AppLink>
          </Button>
        )}
      </div>
    );
  }

  const byLevel = new Map<number, Spell[]>();
  for (const spell of spells) {
    const level = listedLevel(spell);
    byLevel.set(level, [...(byLevel.get(level) ?? []), spell]);
  }
  const levels = [...byLevel.keys()].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-4" data-testid="battle-spells">
      {casting ? (
        <dl className="border-border bg-card grid grid-cols-3 gap-2 rounded-xl border p-3">
          {casting.attack && (
            <Stat label={t('spellAttack')} value={signed(casting.attack.total)}>
              {casting.attack.fixed && t('fixedHint')}
            </Stat>
          )}
          {casting.dc && (
            <Stat label={t('saveDc')} value={String(casting.dc.total)}>
              {casting.dc.fixed && t('fixedHint')}
            </Stat>
          )}
          {casting.ability && (
            <Stat label={t('spellAbility')} value={tAttributes(casting.ability)} />
          )}
        </dl>
      ) : null}
      {/* Without the class an attack may be missing only because it isn't known yet */}
      {!casting?.attack &&
        (castingLoading ? (
          <p aria-busy="true" className="text-muted-foreground text-sm">
            {t('castingLoading')}
          </p>
        ) : castingFailed ? (
          <p role="alert" className="text-danger-flare text-sm">
            {t('castingFailed')}
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            {t(casting ? 'noSpellAttack' : 'noCasting')}
          </p>
        ))}
      {(casting?.attack || !casting) && (
        <p className="text-caption text-muted-foreground">{t('spellsHint')}</p>
      )}
      {!ready && spells.length === 0 && (
        <p aria-busy="true" className="text-muted-foreground text-sm">
          {t('spellsLoading')}
        </p>
      )}
      {levels.map((level) => {
        const all = byLevel.get(level) ?? [];
        // A class that prepares keeps its levelled spells not marked prepared behind a fold; cantrips
        // and a known caster's spells (2014 bard, ranger, sorcerer, warlock) are all at hand
        const folds = level !== 0 && casting?.prepares === true;
        const ready = folds ? all.filter((spell) => spell.isPrepared) : all;
        const resting = folds ? all.filter((spell) => !spell.isPrepared) : [];
        const headingId = `battle-spells-level-${level}`;
        const withSlots = system === 'slots' && level !== 0 && level !== UNKNOWN_LEVEL;
        return (
          <section key={level} aria-labelledby={headingId} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 id={headingId} className="text-label text-muted-foreground">
                {level === UNKNOWN_LEVEL
                  ? tSpells('levelUnknown')
                  : level === 0
                    ? t('cantrips')
                    : t('spellLevel', { level })}
              </h2>
              {withSlots && (
                <SlotLines
                  level={level}
                  slots={slots}
                  pact={pact?.separate ? pact : null}
                  arcanum={arcanumOf(level)}
                  // Without the class, "no slots" may only mean the pact ones aren't known yet
                  classUnknown={castingLoading || castingFailed}
                />
              )}
            </div>
            {ready.length > 0 && (
              <ul className="grid items-start gap-2 xl:grid-cols-2">
                {ready.map((spell) => (
                  <SpellRow
                    key={spell.id}
                    spell={spell}
                    casting={casting}
                    roller={roller}
                    rolls={rolls}
                  />
                ))}
              </ul>
            )}
            {resting.length > 0 && (
              <details className="group">
                <summary className="text-muted-foreground flex min-h-11 cursor-pointer items-center gap-1 text-sm">
                  <AppIcon
                    name="ChevronRight"
                    size={16}
                    aria-hidden="true"
                    className="transition-transform group-open:rotate-90"
                  />
                  {t('unpreparedGroup', { count: resting.length })}
                </summary>
                <ul className="mt-2 grid items-start gap-2 xl:grid-cols-2">
                  {resting.map((spell) => (
                    <SpellRow
                      key={spell.id}
                      spell={spell}
                      casting={casting}
                      roller={roller}
                      rolls={rolls}
                    />
                  ))}
                </ul>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Stat({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd className="text-heading font-sans break-words">{value}</dd>
      {children && <dd className="text-caption text-muted-foreground">{children}</dd>}
    </div>
  );
}

/**
 * What a spell of this level can be cast with, pool by pool: a pact slot (always at its own level),
 * the Mystic Arcanum, the ordinary slots of the level. Read only: nothing here spends one. "No
 * slots" only when there is truly none, since a slot of a higher level casts the spell too
 * (SRD 5.1 p. 100, SRD 5.2.1 p. 104).
 */
function SlotLines({
  level,
  slots,
  pact,
  arcanum,
  classUnknown,
}: {
  level: number;
  slots: Slots;
  pact: PactSlots | null;
  arcanum: Arcanum | null;
  classUnknown: boolean;
}) {
  const t = useTranslations('rolls.battle');
  const lines: { text: string; none: boolean }[] = [];

  if (arcanum) {
    const { name, fromLevel, left, max } = arcanum;
    lines.push(
      left === null
        ? { text: t('arcanumFrom', { name, level: fromLevel }), none: true }
        : { text: t('arcanumLeft', { name, left, max }), none: left === 0 },
    );
  } else if (pact) {
    const { spellLevel, max } = pact;
    const left = max - pact.used;
    lines.push(
      level > spellLevel
        ? { text: t('pactTooLow', { level: spellLevel }), none: true }
        : { text: t('pactSlotsLeft', { level: spellLevel, left, max }), none: left === 0 },
    );
  }

  const leftAt = (at: number) => Math.max(0, (slots[at]?.max ?? 0) - (slots[at]?.used ?? 0));
  const own = slots[level];
  if (own && own.max > 0) {
    const left = leftAt(level);
    lines.push({ text: t('slotsLeft', { left, max: own.max }), none: left === 0 });
  } else if (lines.every(({ none }) => none)) {
    // Nothing above casts it now: a higher slot does. One with none left is worth a line only when
    // there is no other
    const higher = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
      (at) => at > level && (slots[at]?.max ?? 0) > 0,
    );
    const at = higher.find((candidate) => leftAt(candidate) > 0) ?? higher[0];
    if (at !== undefined && (leftAt(at) > 0 || lines.length === 0)) {
      const left = leftAt(at);
      lines.push({
        text: t('higherSlots', { level: at, left, max: slots[at].max }),
        none: left === 0,
      });
    } else if (lines.length === 0 && !classUnknown) {
      lines.push({ text: t('noSlots', { level }), none: true });
    }
  }

  return (
    <div className="flex flex-col sm:items-end">
      {lines.map(({ text, none }) => (
        <p
          key={text}
          className={cn('text-caption', none ? 'text-warning-flare' : 'text-muted-foreground')}
        >
          {text}
        </p>
      ))}
    </div>
  );
}

function SpellRow({
  spell,
  casting,
  roller,
  rolls,
}: {
  spell: Spell;
  casting: Spellcasting | null;
  roller: Roller;
  rolls: SpellRolls;
}) {
  const t = useTranslations('rolls');
  const tSpells = useTranslations('characters');
  const tHomebrew = useTranslations('homebrew');
  const tAttributes = useTranslations('attributes');
  const tDamage = useTranslations('spellsData.damageTypes');
  const tSummary = useTranslations('homebrew.mechanicsSummary');
  const locale = useLocale();
  const slotId = useId();
  const tags = [
    spell.concentration && tSpells('concentration'),
    spell.ritual && tSpells('ritual'),
  ].filter(Boolean);
  const invalid = spell.homebrew?.invalid === true;
  const mechanics = invalid ? undefined : spell.mechanics;
  const level = listedLevel(spell);
  const levels = mechanics && level !== UNKNOWN_LEVEL ? rolls.castLevelsOf(level) : [];
  const [picked, setPicked] = useState<number | null>(null);
  const slotLevel =
    level === 0 ? 0 : picked !== null && levels.includes(picked) ? picked : levels[0];
  const at = mechanics && slotLevel !== undefined ? rolls.spellAt(spell.id, slotLevel) : null;
  // The slot only matters when something grows with it
  const grows = (by: 'slot' | 'character') =>
    !!mechanics &&
    [mechanics.projectiles, ...mechanics.effects].some((part) => part?.scaling?.by === by);
  const picksSlot = levels.length > 1 && grows('slot') && slotLevel !== undefined;
  const critical = rolls.critical.has(spell.id);
  const named =
    slotLevel && slotLevel > 0
      ? t('what.spellAtLevel', { name: spell.name, level: slotLevel })
      : spell.name;
  const source = spell.homebrew?.rulesSource ?? parseContentKey(spell.id)?.source ?? '';
  const showsAttack = casting?.attack && !invalid && (!mechanics || mechanics.attack);
  const damages = at?.lines.some((line) => line.kind === 'damage' && line.text !== null) ?? false;

  return (
    <li className="border-border bg-card flex flex-col gap-2 rounded-xl border p-3">
      <div className="min-w-0">
        <h3 className="text-body font-semibold wrap-anywhere">{spell.name}</h3>
        {tags.length > 0 && (
          <p className="text-caption text-muted-foreground">{tags.join(' · ')}</p>
        )}
        {invalid && <p className="text-caption text-danger-flare">{tHomebrew('invalidData')}</p>}
        {mechanics?.save && (
          <p className="text-caption text-foreground">
            {casting?.dc
              ? t('battle.saveLine', {
                  dc: casting.dc.total,
                  save: tSummary(`save.${mechanics.save.onSuccess}`, {
                    ability: tAttributes(mechanics.save.ability),
                  }),
                })
              : tSummary(`save.${mechanics.save.onSuccess}`, {
                  ability: tAttributes(mechanics.save.ability),
                })}
          </p>
        )}
        {at && mechanics?.projectiles && (
          <p className="text-caption text-muted-foreground">
            {t('battle.projectiles', { count: at.projectiles })}
          </p>
        )}
        {mechanics?.repeats && (
          <p className="text-caption text-muted-foreground">{t('battle.repeats')}</p>
        )}
        {mechanics?.partial && (
          <p className="text-caption text-warning-flare">{t('battle.partial')}</p>
        )}
        {!mechanics && !invalid && (
          <p className="text-caption text-muted-foreground">{t('battle.noMechanics')}</p>
        )}
        {level === 0 && grows('character') && (
          <p className="text-caption text-muted-foreground">
            {t('battle.cantripLevel', { level: rolls.characterLevel })}
          </p>
        )}
      </div>
      {picksSlot && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={slotId} className="text-label text-muted-foreground">
            {t('battle.slotLevel')}
          </label>
          <SelectField
            id={slotId}
            value={String(slotLevel)}
            onValueChange={(value) => setPicked(Number(value))}
            options={levels.map((option) => ({
              value: String(option),
              label: t('battle.slotLevelOption', { level: option }),
            }))}
            className="min-h-11 w-auto min-w-[8rem]"
          />
        </div>
      )}
      {(showsAttack || (at && at.lines.length > 0)) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(9rem,100%),1fr))] gap-2">
          {showsAttack && casting?.attack && (
            <RollTile
              label={t('battle.spellAttack')}
              value={signed(casting.attack.total)}
              press={{
                what: `spell:${spell.id}:attack`,
                title: t('what.spellAttackOf', { name: spell.name }),
                actionId: spell.id,
              }}
              roller={roller}
              usesMode
            />
          )}
          {at?.lines.map((line) => {
            const label =
              line.kind === 'healing'
                ? t('battle.healing')
                : t('battle.damageOfType', {
                    type: tDamage(line.damageType as 'fire'),
                    typeLower: tDamage(line.damageType as 'fire').toLocaleLowerCase(locale),
                  });
            if (line.text === null) {
              return (
                <div key={line.what} className="flex min-h-12 flex-col justify-center px-1">
                  <span className="text-sm">
                    {label}: {tSummary('withAbility', { formula: line.formula })}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {t('battle.needsAbility')}
                  </span>
                </div>
              );
            }
            const crit = critical && line.kind === 'damage' && !!mechanics?.attack;
            if (crit && !line.criticalFits) {
              // Doubled, the dice pass what the dice engine rolls: say so, don't roll a plain hit
              return (
                <div key={line.what} className="flex min-h-12 flex-col justify-center px-1">
                  <span className="text-sm">
                    {label}: {tSummary('withAbility', { formula: line.formula })}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    {t('battle.criticalTooBig')}
                  </span>
                </div>
              );
            }
            return (
              <RollTile
                key={line.what}
                label={label}
                value={crit ? line.criticalText : line.text}
                press={{
                  what: line.what,
                  title:
                    line.kind === 'healing'
                      ? t('what.healingOf', { name: named })
                      : t('what.damageOf', { name: named }),
                  mode: crit ? 'critical' : 'normal',
                  dice: line.dice,
                  ...(line.kind === 'damage' && { actionId: spell.id }),
                }}
                roller={roller}
                highlight={crit}
              />
            );
          })}
        </div>
      )}
      {mechanics?.attack && damages && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 self-start text-sm">
          <input
            type="checkbox"
            checked={critical}
            onChange={(event) => rolls.onCriticalChange(spell.id, event.target.checked)}
            className="accent-character-flare size-4"
          />
          {t('battle.nextCritical')}
        </label>
      )}
      {(spell.description || spell.higherLevel) && (
        <details className="group">
          <summary className="text-muted-foreground flex min-h-11 cursor-pointer items-center gap-1 text-sm">
            <AppIcon
              name="ChevronRight"
              size={16}
              aria-hidden="true"
              className="transition-transform group-open:rotate-90"
            />
            {t('battle.spellText')}
          </summary>
          <div className="text-foreground/90 flex flex-col gap-2 text-sm leading-relaxed">
            {spell.description && (
              <p className="whitespace-pre-wrap">
                <RulesText text={spell.description} source={source} />
              </p>
            )}
            {spell.higherLevel && (
              <p className="text-caption">
                <strong className="text-foreground">
                  {tSpells(level === 0 ? 'cantripUpgrade' : 'atHigherLevels')}:
                </strong>{' '}
                <RulesText text={spell.higherLevel} source={source} />
              </p>
            )}
          </div>
        </details>
      )}
    </li>
  );
}
