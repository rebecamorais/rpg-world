'use client';

import { useState } from 'react';

import { Button } from '@frontend/components/ui/button';
import { Input } from '@frontend/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@frontend/components/ui/tabs';

import { DiceError } from '@shared/dice/errors';

import { FlatDie } from './FlatDie';
import { type Board, ModePicker, RollTile } from './parts';
import { formulaOf } from './simulated-server';
import {
  ABILITY_CHECKS,
  FREE_DICE,
  type LabAction,
  SAVES,
  SKILLS,
  freeRoll,
} from './simulated-sheet';

function ActionCard({ action, board }: { action: LabAction; board: Board }) {
  const [open, setOpen] = useState(false);
  const critical = board.critical.has(action.id);
  return (
    <li className="border-border bg-muted/40 flex flex-col gap-2 rounded-xl border p-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-heading min-w-0 pt-1.5 font-sans">{action.name}</h2>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground -mr-2 shrink-0"
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} details of ${action.name}`}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Hide' : 'Details'}
        </Button>
      </div>
      {action.targetSave && <p className="text-body text-muted-foreground">{action.targetSave}</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2">
        {action.attack && <RollTile roll={action.attack} board={board} />}
        {action.damage.map((roll) => (
          <RollTile key={roll.id} roll={roll} board={board} critical={critical} />
        ))}
      </div>
      {open && (
        <div className="text-body text-muted-foreground flex flex-col gap-1">
          {action.details.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {action.attack && (
            <label className="text-foreground flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="accent-character-flare size-4"
                checked={critical}
                onChange={(event) => board.onCritical(action.id, event.target.checked)}
              />
              Next damage is critical
            </label>
          )}
        </div>
      )}
    </li>
  );
}

function FreeDice({ board }: { board: Board }) {
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-4 gap-2" aria-label="One die">
        {FREE_DICE.map((faces) => {
          const roll = freeRoll(`1d${faces}`);
          return (
            <li key={faces}>
              <button
                type="button"
                data-roll={roll.id}
                aria-label={`Roll a d${faces}`}
                aria-busy={board.busyId === roll.id || undefined}
                onClick={() => board.onRoll(roll)}
                className="focus-ring border-border bg-card hover:border-character-flare active:bg-character-surface text-body flex min-h-20 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border font-semibold"
              >
                <span className="text-character-flare">
                  <FlatDie faces={faces} size="sm" />
                </span>
                d{faces}
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="flex flex-col gap-1"
        onSubmit={(event) => {
          event.preventDefault();
          const roll = freeRoll(text.trim().replace(/d(?=\d)/gi, 'd'));
          try {
            formulaOf(roll);
            board.onRoll(roll);
          } catch (error) {
            if (!(error instanceof DiceError)) throw error;
            setWrong(true);
          }
        }}
      >
        <label htmlFor="lab-formula" className="text-body font-semibold">
          Several dice
        </label>
        <div className="flex gap-2">
          <Input
            id="lab-formula"
            className="h-11 font-mono"
            placeholder="2d6 + 1d8 + INT"
            autoComplete="off"
            spellCheck={false}
            value={text}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? 'lab-formula-error' : undefined}
            onChange={(event) => {
              setText(event.target.value);
              setWrong(false);
            }}
          />
          <Button type="submit" variant="character" className="h-11">
            Roll
          </Button>
        </div>
        {wrong && (
          <p id="lab-formula-error" role="alert" className="text-caption text-danger-flare">
            Use dice, numbers and tags joined by + or −, like 2d6 + 3.
          </p>
        )}
      </form>
    </div>
  );
}

const GROUPS = [
  ['attacks', 'Attacks'],
  ['saves', 'Saves'],
  ['checks', 'Checks'],
  ['dice', 'Dice'],
] as const;

/** Direction B, the recommended one: what the moment asks for, one group at a time. */
export function ContextualCards({ board }: { board: Board }) {
  return (
    <Tabs defaultValue="attacks" className="flex flex-col gap-3">
      <TabsList className="grid h-12 grid-cols-4" aria-label="What to roll">
        {GROUPS.map(([value, label]) => (
          <TabsTrigger key={value} value={value} className="h-10 px-1">
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <ModePicker mode={board.mode} onMode={board.onMode} />
      <TabsContent value="attacks" className="mt-0">
        <ul className="grid gap-3 xl:grid-cols-2">
          {board.actions.map((action) => (
            <ActionCard key={action.id} action={action} board={board} />
          ))}
        </ul>
      </TabsContent>
      <TabsContent value="saves" className="mt-0">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {SAVES.map((roll) => (
            <RollTile key={roll.id} roll={roll} board={board} />
          ))}
        </div>
      </TabsContent>
      <TabsContent value="checks" className="mt-0 flex flex-col gap-4">
        <section aria-labelledby="lab-skills">
          <h2 id="lab-skills" className="text-body mb-2 font-sans font-semibold">
            Skills
          </h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {SKILLS.map((roll) => (
              <RollTile key={roll.id} roll={roll} board={board} />
            ))}
          </div>
        </section>
        <section aria-labelledby="lab-abilities">
          <h2 id="lab-abilities" className="text-body mb-2 font-sans font-semibold">
            Ability, without a skill
          </h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {ABILITY_CHECKS.map((roll) => (
              <RollTile key={roll.id} roll={roll} board={board} />
            ))}
          </div>
        </section>
      </TabsContent>
      <TabsContent value="dice" className="mt-0">
        <FreeDice board={board} />
      </TabsContent>
    </Tabs>
  );
}
