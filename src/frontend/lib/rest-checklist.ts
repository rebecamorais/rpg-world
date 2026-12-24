import { recoveryOn } from '@shared/systems/dnd5e/class-resources';
import type { ResourceBox } from '@shared/systems/dnd5e/class-resources';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import { longRestHitDice } from '@shared/systems/dnd5e/hit-dice';

type RestTarget =
  | 'sheet-hp'
  | 'sheet-hit-dice'
  /** The row of a die after the first, on a sheet of several. */
  | `sheet-hit-dice-${string}`
  | 'sheet-spell-slots'
  | 'sheet-resources'
  | 'sheet-inspiration';

export interface RestItem {
  id: string;
  /** Sheet block the "go" button scrolls to. */
  target: RestTarget | null;
  /** Key under the `restChecklist` messages. */
  message: string;
  values?: Record<string, string | number>;
}

const PACT_SLOTS: RestItem = {
  id: 'pact-slots',
  target: 'sheet-spell-slots',
  message: 'pactSlotsBack',
};

/** "+2" / "−1" (real minus sign) / "+0". */
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** What to update on the sheet after a rest. Pure: nothing here touches the sheet. */
export function buildRestChecklist(input: {
  rest: 'short' | 'long';
  level: number;
  /** The sheet's rules edition: how many hit dice a long rest gives back. None follows 2014. */
  edition?: Edition;
  /** The hit dice left, one entry per type of die. */
  hitDice: { die: string; left: number }[];
  conMod: number;
  boxes: ResourceBox[];
  /** What the long rest gives back to the sheet's magic: slots, points, or nothing to track. */
  magic: 'slots' | 'points' | null;
  /** The class has Pact Magic. */
  hasPactSlots: boolean;
  /** Its slots are on a row of their own, so Recover gives them back and both rests list them. */
  pactSeparate?: boolean;
  /** Temporary HP left: they end on a long rest, but by hand (Recover leaves them). */
  hasTempHp?: boolean;
  /** Song of Rest at this level (bard, SRD 5.1): its name in the locale and its die. */
  songOfRest?: { name: string; die: number } | null;
  /**
   * The long rest gives this character Heroic Inspiration (2024 Human): to mark it, or already
   * marked. By hand: Recover leaves it.
   */
  heroicInspiration?: 'gain' | 'already' | null;
}): RestItem[] {
  const { rest, boxes } = input;

  const boxItems: RestItem[] = boxes.flatMap((box) => {
    const amount = recoveryOn(box, rest);
    return amount === null
      ? []
      : [
          {
            id: `box:${box.key}`,
            target: 'sheet-resources' as const,
            message: 'boxBack',
            values: { name: box.name, amount },
          },
        ];
  });

  if (rest === 'short') {
    const spend = input.hitDice.map(({ die, left }, i): RestItem => ({
      id: i === 0 ? 'spend-hit-dice' : `spend-hit-dice:${die}`,
      target: i === 0 ? 'sheet-hit-dice' : `sheet-hit-dice-${die}`,
      message: 'spendHitDice',
      values: { die, bonus: signed(input.conMod), left },
    }));
    return [
      ...spend,
      ...(input.songOfRest
        ? [
            {
              id: 'song-of-rest',
              target: 'sheet-hit-dice' as const,
              message: 'songOfRest',
              values: { name: input.songOfRest.name, die: `1d${input.songOfRest.die}` },
            },
          ]
        : []),
      ...boxItems,
      ...(input.hasPactSlots ? [PACT_SLOTS] : []),
      {
        id: 'not-back-short',
        target: null,
        message: input.pactSeparate ? 'notBackShortPact' : 'notBackShort',
      },
    ];
  }

  return [
    { id: 'full-hp', target: 'sheet-hp', message: 'fullHp' },
    ...(input.hasTempHp
      ? [{ id: 'temp-hp', target: 'sheet-hp' as const, message: 'tempHpGone' }]
      : []),
    {
      id: 'hit-dice-back',
      target: 'sheet-hit-dice',
      message: 'hitDiceBack',
      values: { count: longRestHitDice(input.level, input.edition) },
    },
    ...(input.magic === 'slots'
      ? [{ id: 'spell-slots', target: 'sheet-spell-slots' as const, message: 'spellSlotsBack' }]
      : []),
    ...(input.magic === 'points'
      ? [{ id: 'spell-points', target: 'sheet-spell-slots' as const, message: 'spellPointsBack' }]
      : []),
    ...(input.pactSeparate ? [PACT_SLOTS] : []),
    ...boxItems,
    ...(input.heroicInspiration
      ? [
          {
            id: 'heroic-inspiration',
            target: 'sheet-inspiration' as const,
            message:
              input.heroicInspiration === 'gain'
                ? 'heroicInspirationGain'
                : 'heroicInspirationAlready',
          },
        ]
      : []),
  ];
}
