'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { useLeaveGuard } from '@frontend/hooks/useUnsavedChanges';

/**
 * A form in a dialog: with something typed and not saved, closing it (X, Esc, a tap outside, its
 * Cancel) or leaving the page asks first. The form says when it has changes through
 * `onDirtyChange`; a save closes the dialog by itself, without passing through here.
 */
export function useDiscardGuard({
  open,
  saving = false,
  onClose,
}: {
  open: boolean;
  /** What was typed is on its way to the server: closing now discards nothing. */
  saving?: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('common');
  const confirm = useConfirm();
  const [dirty, setDirty] = useState(false);
  // Any navigation takes the dialog with it, also one that stays on the same page
  useLeaveGuard(open && dirty, () => false, t('leaveConfirm'));

  const closeOrAsk = async () => {
    if (!dirty || saving) return onClose();
    const ok = await confirm({
      title: t('discardConfirmTitle'),
      description: t('discardConfirm'),
      confirmLabel: t('discard'),
      destructive: true,
    });
    if (ok) onClose();
  };

  return { closeOrAsk, onDirtyChange: setDirty };
}
