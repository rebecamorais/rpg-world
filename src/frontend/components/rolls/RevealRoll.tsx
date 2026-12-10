'use client';

import { useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { revealRoll } from '@frontend/lib/rolls/ask-roll';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

/**
 * Shows the table the total of a hidden roll, and only the total (rolls design, section 9). Once
 * the server says it went out, the button goes away for good in this browser; when it can't say
 * so, the button stays, since revealing twice shows the same number once.
 */
export function RevealRoll({
  entry,
  name,
  compact = false,
  onRevealed,
}: {
  entry: HistoryEntry;
  /** What was rolled, to tell apart the buttons of a list. */
  name: string;
  /** Short words, for a line of the history. */
  compact?: boolean;
  onRevealed: (entry: HistoryEntry) => void;
}) {
  const t = useTranslations('rolls.hidden');
  const { getMessage } = useErrorMessage();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { receipt, partyId } = entry;
  // The button goes away with the focus on it: what it did takes its place
  const outcome = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (done) outcome.current?.focus({ preventScroll: true });
  }, [done]);

  if (done || entry.revealed) {
    return (
      <p
        ref={outcome}
        tabIndex={-1}
        role={done ? 'status' : undefined}
        className="text-caption text-muted-foreground outline-none"
      >
        {t(compact ? 'revealedShort' : 'revealed')}
      </p>
    );
  }
  if (!receipt || !partyId) return null;

  const reveal = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const answer = await revealRoll(partyId, receipt.token);
    setBusy(false);
    if (answer.status === 'published') {
      setDone(true);
      onRevealed({ ...entry, revealed: true });
    } else {
      setProblem(answer.status === 'refused' ? getMessage(answer.code) : t('unconfirmed'));
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant="outline"
        className="h-11"
        aria-label={`${t('reveal')}: ${name}, ${entry.displayTotal}`}
        aria-disabled={busy || undefined}
        onClick={() => void reveal()}
      >
        <AppIcon name="Eye" aria-hidden="true" />
        {t(compact ? 'revealShort' : 'reveal')}
      </Button>
      {problem && (
        <p role="alert" className="text-caption text-warning-flare">
          {problem}
        </p>
      )}
    </div>
  );
}
