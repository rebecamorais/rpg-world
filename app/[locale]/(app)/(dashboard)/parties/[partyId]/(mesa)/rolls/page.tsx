import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { getTranslations } from 'next-intl/server';

import { PartyRollsTab } from '@frontend/components/party/PartyRollsTab';

import { loadParty } from '../../load-party';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ partyId: string }>;
}): Promise<Metadata> {
  const [t, party] = await Promise.all([
    getTranslations('parties.tabs'),
    loadParty((await params).partyId),
  ]);
  return party ? { title: `${party.name} · ${t('rolls')}` } : {};
}

/** The GM's dice at the table; players roll from their own sheets. */
export default async function PartyRollsRoute({
  params,
}: {
  params: Promise<{ partyId: string }>;
}) {
  const { partyId } = await params;
  const party = await loadParty(partyId);
  if (party && party.role !== 'gm') redirect(`/parties/${partyId}`);
  return <PartyRollsTab partyId={partyId} />;
}
