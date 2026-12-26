'use client';

import { type FormEvent, type ReactNode, useId, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Button } from '@frontend/components/ui/button';
import { Input } from '@frontend/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@frontend/components/ui/sheet';
import {
  useCharacterActions,
  useHpCeiling,
  useLoadedCharacter,
} from '@frontend/context/CharacterContext';
import { cn } from '@frontend/lib/utils';

import { type HitPointsChange, applyHitPoints } from '@shared/systems/dnd5e/hit-points';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/** hp_* columns are smallint. */
const SMALLINT_MAX = 32_767;

const CHANGES: { change: HitPointsChange; label: 'damage' | 'heal' | 'setTempHp'; tone: string }[] =
  [
    {
      change: 'damage',
      label: 'damage',
      tone: 'border-danger-muted bg-danger-surface text-danger-flare hover:bg-danger-surface',
    },
    {
      change: 'heal',
      label: 'heal',
      tone: 'border-success-muted bg-success-surface text-success-flare hover:bg-success-surface',
    },
    { change: 'temp', label: 'setTempHp', tone: '' },
  ];

/** The HP here are known to be old: nothing may be applied to them until they are read again. */
export interface HitPointsReread {
  /** Why the last read failed, translated; null while one is on its way. */
  error: string | null;
  retry: () => void;
}

/**
 * "You take 7 damage": one number and one button, saved at once (no save button mid-combat),
 * with an Undo on the toast. `children` is the trigger, a button. `onSaved` runs after each save
 * (and after an Undo), for screens that show the HP from elsewhere (the combat).
 * Opens with the focus in the number; Enter applies the selected change (Damage until another
 * one is used), and a second Enter or click while it saves does nothing. With `reread`, the number
 * can be typed but not applied.
 */
export function AdjustHitPoints({
  children,
  onSaved,
  reread = null,
}: {
  children: ReactNode;
  onSaved?: () => void;
  reread?: HitPointsReread | null;
}) {
  const t = useTranslations('combatStats');
  const tCommon = useTranslations('common');
  const character = useLoadedCharacter();
  const { saveNow } = useCharacterActions();
  const hpCeiling = useHpCeiling();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  // What Enter applies: the last change used, Damage at first (the common case mid-combat)
  const [selected, setSelected] = useState<HitPointsChange>('damage');
  // The state above only shows on the next render: a double Enter would get past it
  const busy = useRef(false);
  const field = useRef<HTMLInputElement>(null);
  const hintId = useId();

  const value = /^\d+$/.test(amount) ? Math.min(Number(amount), SMALLINT_MAX) : null;
  const temp = character.hpTemp ?? 0;

  const rereading = !!reread && !reread.error;

  const canApply = (change: HitPointsChange) =>
    // Temporary HP can be set to 0 (to drop them); damage and healing need an amount
    !reread && value !== null && (change === 'temp' || value > 0);

  const apply = async (change: HitPointsChange) => {
    if (value === null || !canApply(change) || busy.current) return;
    busy.current = true;
    setSelected(change);
    // Healed up to the saved max: the server caps there, whatever max waits in the draft
    const fields = applyHitPoints({ ...character, hpMax: hpCeiling }, change, value);
    // What Undo puts back: these same fields, as they were
    const was: Partial<DnD5eCharacter> = {
      hpCurrent: character.hpCurrent,
      hpTemp: temp,
      deathSaves: character.deathSaves ?? { successes: 0, failures: 0 },
    };
    const before = Object.fromEntries(
      Object.keys(fields).map((key) => [key, was[key as keyof DnD5eCharacter]]),
    ) as Partial<DnD5eCharacter>;

    setSaving(true);
    try {
      await saveNow(fields);
    } catch {
      // saveNow already showed the error; the sheet stays open with the number typed
      return;
    } finally {
      busy.current = false;
      setSaving(false);
    }

    setOpen(false);
    setAmount('');
    onSaved?.();
    const after = { current: fields.hpCurrent ?? character.hpCurrent, max: character.hpMax };
    const afterTemp = fields.hpTemp ?? temp;
    toast.success(
      afterTemp > 0 ? t('hpSavedTemp', { ...after, temp: afterTemp }) : t('hpSaved', after),
      {
        action: {
          label: t('undo'),
          onClick: () =>
            saveNow(before)
              .then(() => onSaved?.())
              .catch(() => {}),
        },
      },
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void apply(selected);
  };

  const selectedLabel = CHANGES.find((c) => c.change === selected)!.label;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent
        side="bottom"
        // Straight to the number: on a phone that is the tap that opens the keypad. Selected, so a
        // number left from a closed attempt is replaced, not added to ("3" then "5" made 35)
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          field.current?.focus();
          field.current?.select();
        }}
        className="mx-auto flex w-full max-w-md flex-col gap-5 rounded-t-xl sm:bottom-6 sm:rounded-xl sm:border"
      >
        <SheetHeader className="pr-8 text-left">
          <SheetTitle>{t('adjustHp')}</SheetTitle>
          <SheetDescription>{t('adjustHpDescription')}</SheetDescription>
        </SheetHeader>

        <p className="text-muted-foreground font-mono text-sm tabular-nums">
          {t('hitPointsShort')} {character.hpCurrent} / {character.hpMax}
          {temp > 0 && <span className="text-warning-flare"> (+{temp})</span>}
        </p>

        {reread?.error && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-danger-flare text-sm">{reread.error}</p>
            <Button
              variant="outline"
              className="pointer-coarse:min-h-11"
              onClick={() => {
                // The button leaves with the message: the focus goes back to the number
                field.current?.focus();
                reread.retry();
              }}
            >
              {tCommon('retry')}
            </Button>
          </div>
        )}

        <form onSubmit={submit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="hp-amount" className="text-label text-muted-foreground">
              {t('adjustHpAmount')}
            </label>
            <Input
              ref={field}
              id="hp-amount"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="done"
              aria-describedby={hintId}
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))}
              className="h-14 text-center font-mono text-3xl font-bold tabular-nums md:text-3xl"
            />
            <p id={hintId} className="text-caption text-muted-foreground">
              {t('adjustHpEnter', { action: t(selectedLabel) })}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {CHANGES.map(({ change, label, tone }) =>
              // The selected one is the form's submit button: Enter and its click both go
              // through onSubmit, once
              change === selected ? (
                <Button
                  key={change}
                  type="submit"
                  variant="outline"
                  disabled={!canApply(change)}
                  loading={saving || rereading}
                  className={cn('h-12 font-semibold ring-2 ring-current/40', tone)}
                >
                  {t(label)}
                </Button>
              ) : (
                <Button
                  key={change}
                  type="button"
                  variant="outline"
                  onClick={() => apply(change)}
                  disabled={!canApply(change)}
                  loading={saving || rereading}
                  className={cn('h-12 font-semibold', tone)}
                >
                  {t(label)}
                </Button>
              ),
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
