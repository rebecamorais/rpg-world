'use client';

import { useTranslations } from 'next-intl';

import { useArmorClass } from './useArmorClass';

/** An AC as text. `null` is an automatic AC that can't be known now: a dash, never an old number. */
export function ArmorClassValue({
  value,
  loading = false,
}: {
  value: number | null;
  loading?: boolean;
}) {
  const t = useTranslations('armorClass');
  if (value !== null) return value;
  return (
    <>
      <span aria-hidden="true">{loading ? '…' : '—'}</span>
      <span className="sr-only">{t(loading ? 'loading' : 'unknown')}</span>
    </>
  );
}

/** The AC in force on the loaded sheet, read only. */
export function SheetArmorClassValue() {
  const { value, loading } = useArmorClass();
  return <ArmorClassValue value={value} loading={loading} />;
}
