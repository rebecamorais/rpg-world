import { useTranslations } from 'next-intl';

import { NumberInput } from '@frontend/components/ui/number-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frontend/components/ui/select';
import { StatBlock } from '@frontend/components/ui/stat-block';
import {
  useCharacterActions,
  useCharacterMeta,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { useClassContents } from '@frontend/hooks/useClassResources';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { inheritHitDie, setHitDiceSpent, setHitDie } from '@frontend/lib/character-sheet-updates';

import {
  classBasics,
  effectiveHitDie,
  sheetHitDicePools,
} from '@shared/systems/dnd5e/class-defaults';
import { classesOf, separateLevels } from '@shared/systems/dnd5e/class-levels';
import { HIT_DIE_OPTIONS, hitDiceByPool } from '@shared/systems/dnd5e/hit-dice';

/** The select's value for "back to the class's die": not a die, so it never gets stored. */
const FOLLOW_CLASS = 'class';

/** Dice left to spend, one row per type of die: "5/5 d10" over "3/3 d8" on a Fighter 5 / Rogue 3. */
export function HitDiceBlock({
  className,
  inputClassName,
}: {
  className?: string;
  inputClassName?: string;
}) {
  const t = useTranslations('combatStats');
  const tRemaining = useTranslations('hitDiceRemaining');
  const character = useLoadedCharacter();
  const { update, saveNow } = useCharacterActions();
  const { id } = useCharacterMeta();
  const { readOnly } = useSheetSource(id);
  const { contents, loading } = useClassContents(
    character.edition,
    classesOf(character).map(({ classId }) => classId),
  );
  // The die the player set, else the class's; a sheet with neither shows a d8
  const {
    die: hitDie,
    source,
    classDefault,
  } = effectiveHitDie(character.hitDice, classBasics(character.edition, contents[0] ?? null));
  // Only where it shows: a die set by hand that is the class's anyway needs no way back
  const canFollowClass = source === 'manual' && classDefault !== null && classDefault !== hitDie;
  const pools = sheetHitDicePools(character, contents);

  return (
    <StatBlock
      id="sheet-hit-dice"
      className={className}
      icon="dice-target"
      label={t('hitDice')}
      hint={t('hints.hitDice')}
    >
      <div className="flex flex-col">
        {hitDiceByPool(character.hitDice, pools).map(({ die, total, spent }, i) => (
          <div
            key={die}
            // Where the rest checklist's "go" for this die lands; the first one's is the block
            id={i > 0 ? `sheet-hit-dice-${die}` : undefined}
            data-testid="hit-dice-pool"
            className="flex items-baseline gap-0.5"
          >
            <NumberInput
              ghost
              aria-label={
                pools.length > 1 ? tRemaining('labelOfDie', { die }) : tRemaining('label')
              }
              // Where the rest checklist's "go" lands
              data-rest-focus
              value={total - spent}
              min={0}
              max={total}
              // Until the classes' dice are known there is one row, which isn't where they go
              disabled={readOnly || (loading && separateLevels(character) !== null)}
              // Spending a die is play, not a sheet edit: it saves at once
              onValueChange={(left) => saveNow(setHitDiceSpent(pools, die, total - left))}
              showIcon={false}
              className={inputClassName}
            />
            <span data-testid="hit-dice-total" className="text-muted-foreground text-base">
              <span aria-hidden="true">/</span>
              {total}
            </span>
            {i === 0 ? (
              <Select
                value={hitDie}
                onValueChange={(val) => {
                  const picked = HIT_DIE_OPTIONS.find((option) => option === val);
                  if (picked) update(setHitDie(picked));
                  else if (val === FOLLOW_CLASS) update(inheritHitDie());
                }}
              >
                <SelectTrigger
                  aria-label={t('hitDice')}
                  className="ml-1.5 h-7 gap-0.5 border-none bg-transparent p-0 font-mono text-base font-bold shadow-none backdrop-blur-none hover:bg-transparent pointer-coarse:h-11 pointer-coarse:min-w-11 [&>span]:line-clamp-none"
                >
                  <SelectValue>{hitDie}</SelectValue>
                </SelectTrigger>
                <SelectContent className="min-w-[80px]">
                  {HIT_DIE_OPTIONS.map((key) => (
                    <SelectItem key={key} value={key} className="font-mono">
                      {t(`diceOptions.${key}`)}
                    </SelectItem>
                  ))}
                  {canFollowClass && (
                    <SelectItem value={FOLLOW_CLASS}>
                      {t('followClassDie', { die: classDefault })}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            ) : (
              <span className="ml-1.5 text-base">{die}</span>
            )}
          </div>
        ))}
      </div>
    </StatBlock>
  );
}
