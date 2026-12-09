'use client';

import type { ReactNode } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@frontend/components/ui/dialog';
import { AppIcon } from '@frontend/components/ui/icon';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { characterTheme } from '@frontend/lib/color-utils';

import { DraftDialogFooter } from './DraftDialogFooter';
import { ProficiencyDot } from './ProficiencyLegend';

/**
 * Where the proficiencies of a card (skills, saving throws) are changed: behind its gear, so
 * reading the card never edits the sheet. Each change goes into the sheet's draft right away.
 */
export function ProficiencyDialog({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const t = useTranslations('common');
  const { accentColor } = useLoadedCharacter();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={title}
          className="text-muted-foreground hover:text-foreground touch-target h-8 w-8"
        >
          <AppIcon name="Settings2" size="sm" />
        </Button>
      </DialogTrigger>
      <DialogContent
        className="character-context sm:max-w-[425px]"
        style={characterTheme(accentColor).style}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ul className="max-h-[60vh] overflow-y-auto">{children}</ul>
        <DraftDialogFooter>
          <DialogClose asChild>
            <Button variant="character">{t('done')}</Button>
          </DialogClose>
        </DraftDialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One row of the dialog: the whole row changes the proficiency, and the state is in words. */
export function ProficiencyToggle({
  label,
  name,
  proficient,
  expertise = false,
  onToggle,
  action,
}: {
  label: string;
  /** The button's name, with the state in it: "Proficient in Stealth". */
  name: string;
  proficient: boolean;
  expertise?: boolean;
  onToggle: () => void;
  /** Beside the row, e.g. "back to the class". */
  action?: ReactNode;
}) {
  const t = useTranslations('skills');

  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        aria-label={name}
        onClick={onToggle}
        className="group focus-ring hover:bg-muted flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left text-sm"
      >
        <ProficiencyDot proficient={proficient} expertise={expertise} />
        <span className="flex-1 font-medium">{label}</span>
        <span className="text-caption text-muted-foreground">
          {t(expertise ? 'expertise' : proficient ? 'proficient' : 'none')}
        </span>
      </button>
      {action}
    </li>
  );
}
