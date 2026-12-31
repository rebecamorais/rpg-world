'use client';

import { useId, useState } from 'react';

import { useFormatter, useTranslations } from 'next-intl';

import { ChoiceSelect } from '@frontend/components/character/ChoiceSelect';
import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@frontend/components/ui/dialog';
import { FieldLabel } from '@frontend/components/ui/field';
import { AppIcon } from '@frontend/components/ui/icon';
import { Input } from '@frontend/components/ui/input';
import { NumberStepper } from '@frontend/components/ui/number-stepper';
import { CLASS_ICONS } from '@frontend/constants/character-choices';
import { useCharacterActions, useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useCharacterChoices } from '@frontend/hooks/useCharacterChoices';
import { joinClassLevels, setClassLevels } from '@frontend/lib/character-sheet-updates';
import { CharacterClass } from '@frontend/types/spells';

import {
  type ClassLevel,
  MAX_CLASSES,
  MAX_LEVEL,
  MIN_CLASSES,
  isMulticlass,
  levelsDiffer,
  mainClassOf,
  missingPrerequisites,
  separateLevels,
  suggestLevels,
  totalLevel,
} from '@shared/systems/dnd5e/class-levels';

/** Same limit as the API's character schema. */
const TEXT_MAX = 100;

interface Row {
  id: string;
  /** A listed class, or null while none is picked or the player writes their own in `name`. */
  classId: CharacterClass | null;
  name: string;
  level: number;
  subclass: string;
}

const LISTED = new Set<string>(Object.values(CharacterClass));

const newRow = (row: Partial<Row> = {}): Row => ({
  id: crypto.randomUUID(),
  classId: null,
  name: '',
  level: 1,
  subclass: '',
  ...row,
});

type Problem = 'errorClass' | 'errorRepeated' | 'errorTotal' | 'errorFew';

function problemOf(rows: Row[]): Problem | null {
  if (rows.length < MIN_CLASSES) return 'errorFew';
  if (rows.some(({ classId, name }) => !classId && !name.trim())) return 'errorClass';
  const listed = rows.flatMap(({ classId }) => classId ?? []);
  if (new Set(listed).size < listed.length) return 'errorRepeated';
  return totalLevel(rows) > MAX_LEVEL ? 'errorTotal' : null;
}

const levelsOf = (rows: Row[]): ClassLevel[] =>
  rows.map(({ id, classId, name, level, subclass }) => ({
    ...(classId ? { classId } : { classId: `custom:${id}` as const, name: name.trim() }),
    level,
    ...(subclass.trim() && { subclass: subclass.trim() }),
  }));

/**
 * Sets the level in each class (MULTI-D1). It goes to the sheet's draft, like any other edit: the
 * save bar saves it. Nothing is read from the class text without the player confirming it here.
 */
function ClassLevelsDialog({
  adding = false,
  children,
}: {
  /** Opens with one more class to choose, on a sheet of one. */
  adding?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        {/* Mounted per opening: the rows start from the sheet as it is then */}
        <ClassLevelsForm adding={adding} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ClassLevelsForm({ adding, onClose }: { adding: boolean; onClose: () => void }) {
  const t = useTranslations('classLevels');
  const tHeader = useTranslations('characterHeader');
  const character = useLoadedCharacter();
  const { update } = useCharacterActions();
  const { classLabelOf } = useCharacterChoices();
  const tAttributes = useTranslations('attributes');
  const format = useFormatter();
  const errorId = useId();
  const saved = separateLevels(character);
  const writtenClass = character.class?.trim() ?? '';

  const [rows, setRows] = useState<Row[]>(() => {
    if (saved) {
      return saved.map(({ classId, name = '', level, subclass = '' }) =>
        LISTED.has(classId)
          ? newRow({ classId: classId as CharacterClass, level, subclass })
          : // Its id stays, so the class is the same one after the edit
            newRow({ id: classId.slice('custom:'.length), name, level, subclass }),
      );
    }
    const suggested: Partial<Row>[] = suggestLevels(character).map(({ classId, level }) => ({
      classId: classId as CharacterClass,
      level,
    }));
    // A class of the player's own, that the text matcher doesn't know; its level has its own field
    const own = { name: writtenClass.replace(/\s*\d+$/, ''), level: character.level };
    const [first = own, ...others] = suggested;
    return [
      // The sheet's one subclass belongs to the class it was read with: the first
      newRow({ ...first, subclass: character.subclass ?? '' }),
      ...others.map(newRow),
      // The new class brings a level of its own, as the rule does; the total is on screen
      ...(adding ? [newRow()] : []),
    ];
  });
  const change = (id: string, edit: Partial<Row>) =>
    setRows((now) => now.map((row) => (row.id === id ? { ...row, ...edit } : row)));

  const problem = problemOf(rows);
  const options = Object.values(CharacterClass).map((value) => ({
    value,
    label: classLabelOf(value),
    icon: CLASS_ICONS[value],
  }));

  /** "Strength 13 or Dexterity 13", or null when the scores are enough. */
  const missingOf = ({ classId }: Row) => {
    const missing = classId ? missingPrerequisites(classId, character.attributes) : [];
    if (missing.length === 0) return null;
    return format.list(
      missing.map((options) =>
        format.list(
          options.map((key) => `${tAttributes(key)} 13`),
          { type: 'disjunction' },
        ),
      ),
    );
  };

  const apply = () => {
    if (problem) return;
    update(setClassLevels(levelsOf(rows), (id) => classLabelOf(id as CharacterClass)));
    onClose();
  };

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        // The dialog is a portal: React still bubbles this to a form around its trigger
        event.stopPropagation();
        apply();
      }}
    >
      <DialogHeader>
        <DialogTitle>{t('title')}</DialogTitle>
        <DialogDescription>{t('description')}</DialogDescription>
      </DialogHeader>
      {/* The rows only have the listed classes the text names: what else it says is the player's to
          put back, so it is shown before it is replaced */}
      {!saved && !LISTED.has(writtenClass) && (
        <p className="text-sm">{t('writtenClass', { text: writtenClass })}</p>
      )}

      <ol className="flex flex-col gap-4">
        {rows.map((row, i) => {
          const className = row.classId
            ? classLabelOf(row.classId)
            : row.name.trim() || t('classOf', { number: i + 1 });
          const missing = missingOf(row);
          return (
            <li key={row.id} className="border-border flex flex-col gap-3 rounded-md border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <ChoiceSelect
                    id={`class-level-${row.id}`}
                    label={t('classOf', { number: i + 1 })}
                    value={row.classId ?? row.name}
                    matched={row.classId}
                    options={options}
                    onChange={(value) =>
                      change(
                        row.id,
                        LISTED.has(value)
                          ? { classId: value as CharacterClass, name: '' }
                          : { classId: null, name: value },
                      )
                    }
                    placeholder={t('classPlaceholder')}
                    otherLabel={tHeader('otherOption')}
                    otherPlaceholder={tHeader('classOtherPlaceholder')}
                    maxLength={TEXT_MAX}
                  />
                </div>
                {rows.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="touch-target relative shrink-0"
                    aria-label={t('remove', { className })}
                    onClick={() => setRows((now) => now.filter(({ id }) => id !== row.id))}
                  >
                    <AppIcon name="X" size="sm" aria-hidden="true" />
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex flex-col gap-1">
                  <FieldLabel htmlFor={`class-level-number-${row.id}`}>
                    {t('levelOf', { className })}
                  </FieldLabel>
                  <NumberStepper
                    id={`class-level-number-${row.id}`}
                    min={1}
                    max={MAX_LEVEL}
                    value={row.level}
                    onChange={(level) => change(row.id, { level })}
                    size="sm"
                    containerClassName="justify-start py-0"
                  />
                </div>
                <div className="flex min-w-40 flex-1 flex-col gap-1">
                  <FieldLabel htmlFor={`class-level-subclass-${row.id}`}>
                    {t('subclassOf', { className })}
                  </FieldLabel>
                  <Input
                    id={`class-level-subclass-${row.id}`}
                    value={row.subclass}
                    maxLength={TEXT_MAX}
                    placeholder={t('subclassHint')}
                    onChange={(event) => change(row.id, { subclass: event.target.value })}
                  />
                </div>
              </div>
              {missing && (
                <p className="text-caption text-muted-foreground">
                  {t('prerequisite', { className, missing })}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="pointer-coarse:h-11"
          disabled={rows.length >= MAX_CLASSES}
          onClick={() => setRows((now) => [...now, newRow()])}
        >
          {t('add')}
        </Button>
        <p className="text-sm font-medium tabular-nums">
          {t('total', { total: totalLevel(rows) })}
        </p>
      </div>
      <p id={errorId} role="status" className="text-caption text-error-flare min-h-4">
        {problem && t(problem === 'errorFew' && !saved ? 'errorFewNew' : problem)}
      </p>

      <DialogFooter>
        {saved && (
          <Button
            type="button"
            variant="ghost"
            className="sm:mr-auto"
            onClick={() => {
              update(joinClassLevels());
              onClose();
            }}
          >
            {t('join')}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button
          type="submit"
          variant="character"
          disabled={problem !== null}
          aria-describedby={errorId}
        >
          {t('apply')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Under the class field of a sheet of one class: the way to a second one. */
export function AddClassButton() {
  const t = useTranslations('classLevels');
  const character = useLoadedCharacter();
  // Two in the text already have the invite, and no class yet has nothing to add to
  if (isMulticlass(character) || !character.class?.trim()) return null;
  return (
    <ClassLevelsDialog adding>
      <Button variant="outline" size="sm" className="self-start pointer-coarse:h-11">
        {t('add')}
      </Button>
    </ClassLevelsDialog>
  );
}

/** The class field of a sheet with its levels apart: what it has, and the way to change it. */
export function ClassLevelsField() {
  const t = useTranslations('classLevels');
  const tHeader = useTranslations('characterHeader');
  const { class: text } = useLoadedCharacter();
  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <span className="text-label text-muted-foreground">{tHeader('class')}</span>
      <span className="text-heading break-words">{text}</span>
      <ClassLevelsDialog>
        <Button variant="outline" size="sm" className="pointer-coarse:h-11">
          {t('edit')}
        </Button>
      </ClassLevelsDialog>
    </div>
  );
}

/**
 * On a sheet whose text names more than one class, says what the app does with it and offers to
 * set the levels apart. Once they are, it only speaks when they and the sheet's level disagree.
 */
export function ClassLevelsInvite() {
  const t = useTranslations('classLevels');
  const titleId = useId();
  const character = useLoadedCharacter();
  const { classLabelOf } = useCharacterChoices();
  const levels = separateLevels(character);
  const differ = levelsDiffer(character);
  if (levels ? !differ : !isMulticlass(character)) return null;

  return (
    <section
      aria-labelledby={titleId}
      className="border-info-muted bg-info-surface flex flex-col items-start gap-2 rounded-md border px-4 py-3"
    >
      <h2 id={titleId} className="text-info-flare text-sm font-medium">
        {t(levels ? 'title' : 'inviteTitle')}
      </h2>
      <p className="text-sm">
        {levels
          ? t('differ', { sum: totalLevel(levels), level: character.level })
          : t('inviteText', {
              level: character.level,
              className: classLabelOf(mainClassOf(character).classId as CharacterClass),
            })}
      </p>
      <ClassLevelsDialog>
        <Button variant="character" size="sm" className="pointer-coarse:h-11">
          {t(levels ? 'edit' : 'separate')}
        </Button>
      </ClassLevelsDialog>
    </section>
  );
}
