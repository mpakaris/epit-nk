'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Page, Loading, useLoad } from '@/components/superadmin/ui';
import SavedBusinesses from '@/components/superadmin/businessProfile/SavedBusinesses';
import { checkAgain } from '@/components/superadmin/businessProfile/checkAgain';

export default function Businesses() {
  const router = useRouter();
  const { data, error, reload } = useLoad('/api/superadmin/business-profile');
  const [busy, setBusy] = useState(null);
  const [failed, setFailed] = useState(null);

  const run = async (id) => {
    setBusy(id);
    setFailed(null);
    try {
      const savedId = await checkAgain(id);
      if (savedId) router.push(`/superadmin/business-profile/new?check=${savedId}`);
      else setFailed('The check ran but could not be saved.');
    } catch (err) {
      setFailed(err.message || 'The check failed.');
    }
    setBusy(null);
  };

  return (
    <Page title="Businesses" sub="Everyone checked so far. Opening is free; Check again spends searches, with the same options as last time.">
      {failed && <p className="sa-alert" role="alert">{failed}</p>}
      {data ? <SavedBusinesses businesses={data.businesses} busy={busy} onCheckAgain={run} /> : <Loading error={error} retry={reload} />}
    </Page>
  );
}
