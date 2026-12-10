'use client';

/*
 * Directions A and C of the exploration: complete enough to be compared with the recommended one
 * (ContextualCards), not polished. Same rolls, same panel, another way to reach them.
 */
import { useState } from 'react';

import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@frontend/components/ui/dialog';

import { type Board, type D20Mode, ModePicker, RollTile } from './parts';
import { modeName } from './presentation';
import {
  ABILITY_CHECKS,
  FREE_DICE,
  INITIATIVE,
  type LabRoll,
  SAVES,
  SKILLS,
  freeRoll,
} from './simulated-sheet';

const Title = ({ children }: { children: string }) => (
  <h2 className="text-body text-muted-foreground mt-2 font-sans font-semibold">{children}</h2>
);
const dieRoll = (faces: number): LabRoll => ({ ...freeRoll(`1d${faces}`), label: `d${faces}` });

/** Direction A: everything at once, small. For who knows the sheet by heart. */
export function CompactPanel({ board }: { board: Board }) {
  return (
    <div className="flex flex-col gap-2">
      <ModePicker mode={board.mode} onMode={board.onMode} />
      <Title>Attacks</Title>
      {board.actions.map((action) => (
        <div
          key={action.id}
          className="grid gap-1 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-center"
        >
          <span className="text-body">{action.name}</span>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-1">
            {[...(action.attack ? [action.attack] : []), ...action.damage].map((roll) => (
              <RollTile
                key={roll.id}
                roll={roll}
                board={board}
                dense
                critical={roll.type === 'damage' && board.critical.has(action.id)}
              />
            ))}
          </div>
        </div>
      ))}
      <Title>Saves</Title>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
        {SAVES.map((roll) => (
          <RollTile key={roll.id} roll={roll} board={board} dense />
        ))}
      </div>
      <Title>Skills</Title>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
        {SKILLS.map((roll) => (
          <RollTile key={roll.id} roll={roll} board={board} dense />
        ))}
      </div>
      <Title>Abilities</Title>
      <div className="grid grid-cols-2 gap-1 md:grid-cols-3">
        {ABILITY_CHECKS.map((roll) => (
          <RollTile key={roll.id} roll={roll} board={board} dense />
        ))}
      </div>
      <Title>Dice</Title>
      <div className="grid grid-cols-4 gap-1 md:grid-cols-7">
        {FREE_DICE.map((faces) => (
          <RollTile key={faces} roll={dieRoll(faces)} board={board} dense />
        ))}
      </div>
    </div>
  );
}

/** Direction C: name the action, then say how, then roll. Closest to Foundry. */
export function ActionFlow({ board }: { board: Board }) {
  const [asking, setAsking] = useState<LabRoll | null>(null);
  const groups: [string, LabRoll[]][] = [
    [
      'Actions',
      board.actions.map((a) => ({ ...(a.attack ?? a.damage[0]), label: a.name, value: '' })),
    ],
    ['Saves', SAVES],
    ['Checks', [...SKILLS, ...ABILITY_CHECKS]],
    ['Dice', FREE_DICE.map(dieRoll)],
  ];
  const ask = (roll: LabRoll) =>
    roll.type === 'free' ? board.onRoll(roll, 'normal') : setAsking(roll);
  const go = (mode: D20Mode | 'critical') => {
    if (asking) board.onRoll(asking, mode);
    setAsking(null);
  };
  const isDamage = asking?.type === 'damage';
  return (
    <div className="flex flex-col gap-3">
      <RollTile roll={INITIATIVE} board={{ ...board, onRoll: ask }} />
      {groups.map(([name, rolls], i) => (
        <details key={name} open={i === 0} className="border-border rounded-xl border">
          <summary className="focus-ring text-heading flex min-h-12 cursor-pointer items-center rounded-xl px-3">
            {name}
          </summary>
          <div className="grid grid-cols-2 gap-2 p-3 pt-0">
            {rolls.map((roll) => (
              <RollTile key={roll.id} roll={roll} board={{ ...board, onRoll: ask }} />
            ))}
          </div>
        </details>
      ))}
      <Dialog open={asking !== null} onOpenChange={(open) => !open && setAsking(null)}>
        <DialogContent>
          <DialogTitle>{asking?.title}</DialogTitle>
          <DialogDescription>{asking?.formula}</DialogDescription>
          <div className="flex flex-wrap gap-2">
            {(isDamage
              ? (['normal', 'critical'] as const)
              : (['disadvantage', 'normal', 'advantage'] as const)
            ).map((mode) => (
              <Button
                key={mode}
                className="h-12 flex-1"
                variant={mode === 'normal' ? 'character' : 'outline'}
                autoFocus={mode === 'normal'}
                onClick={() => go(mode)}
              >
                {modeName[mode]}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
