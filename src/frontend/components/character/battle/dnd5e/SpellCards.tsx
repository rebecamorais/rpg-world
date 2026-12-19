'use client';

import { useTranslations } from 'next-intl';

import { RollTile } from '@frontend/components/rolls/RollTile';
import type { Roller } from '@frontend/components/rolls/roll-request';
import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import AppLink from '@frontend/demo/AppLink';
import { UNKNOWN_LEVEL, listedLevel } from '@frontend/lib/spell-level';
import { cn } from '@frontend/lib/utils';
import type { Spell } from '@frontend/types/spells';

import type { Spellcasting } from '@shared/systems/dnd5e/dice/spell-roll';
import type { MagicSystem } from '@shared/systems/dnd5e/magic-system';
import type { PactSlots } from '@shared/systems/dnd5e/pact-slots';

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);

type Slots = Record<string, { max: number; used: number }>;
interface Arcanum {
  name: string;
  fromLevel: number;
  max: number;
  /** Null before the class level that gives it. */
  left: number | null;
}

/**
 * The sheet's spells in the Battle (#400): its spell attack and save DC, and each spell with the
 * spell attack the server rolls for it. Only what the data carries: no spell has a structured
 * attack, save or damage yet, so the person picks the attack when the spell asks for one, rolls the
 * damage in Dice and marks the slot on the sheet. Read only, like the rest of the Battle.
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
              <ul className="grid gap-2 xl:grid-cols-2">
                {ready.map((spell) => (
                  <SpellRow key={spell.id} spell={spell} casting={casting} roller={roller} />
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
                <ul className="mt-2 grid gap-2 xl:grid-cols-2">
                  {resting.map((spell) => (
                    <SpellRow key={spell.id} spell={spell} casting={casting} roller={roller} />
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
}: {
  spell: Spell;
  casting: Spellcasting | null;
  roller: Roller;
}) {
  const t = useTranslations('rolls');
  const tSpells = useTranslations('characters');
  const tHomebrew = useTranslations('homebrew');
  const tags = [
    spell.concentration && tSpells('concentration'),
    spell.ritual && tSpells('ritual'),
  ].filter(Boolean);
  const invalid = spell.homebrew?.invalid === true;

  return (
    <li className="border-border bg-card flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
      <div className="min-w-0 flex-1">
        <h3 className="text-body font-semibold wrap-anywhere">{spell.name}</h3>
        {tags.length > 0 && (
          <p className="text-caption text-muted-foreground">{tags.join(' · ')}</p>
        )}
        {invalid && <p className="text-caption text-danger-flare">{tHomebrew('invalidData')}</p>}
      </div>
      {casting?.attack && !invalid && (
        <div className="w-full sm:w-auto sm:min-w-[9rem]">
          <RollTile
            label={t('battle.spellAttack')}
            value={signed(casting.attack.total)}
            press={{
              what: `spell:${spell.id}:attack`,
              title: t('what.spellAttackOf', { name: spell.name }),
            }}
            roller={roller}
            usesMode
          />
        </div>
      )}
    </li>
  );
}
