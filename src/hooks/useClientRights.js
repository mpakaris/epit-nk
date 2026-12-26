'use client';

import { useEffect } from 'react';
import { useApp } from '@/context/AppContext';

/**
 * May this user pick or create a client in this workspace? Always in personal;
 * in a collective only its owner. Pass the form's setter to drop a choice made elsewhere.
 */
export default function useClientRights(collectiveId, clear) {
  const { collectives = [] } = useApp();
  const inCollective = !!collectiveId && collectiveId !== 'personal';
  const canSet = !inCollective || collectives.find(c => c.collective_id === collectiveId)?.role === 'owner';

  useEffect(() => { if (!canSet) clear?.(''); }, [canSet]); // eslint-disable-line react-hooks/exhaustive-deps

  return canSet;
}
