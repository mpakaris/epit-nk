'use client';

import { useContext, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { apiFetch } from '@/lib/apiFetch';
import { CreateParams } from './createContext';

/**
 * Workspace, plan limit and "where to go afterwards", shared by the desktop create dialogs.
 * A project card's "+" passes everything it knows in the URL (`params`).
 */
export function useCreateDoc() {
  const router = useRouter();
  const inPlace = useContext(CreateParams);
  const urlParams = useSearchParams();
  const params = inPlace?.params ?? urlParams;
  const { effectiveCollectives, activeCollectiveId, setActiveContext, isDemoMode } = useApp();
  const ws = params.get('ws');
  const [collectiveId, setCollectiveId] = useState(ws ? (ws === 'personal' ? null : ws) : activeCollectiveId || null);

  const collectives = (effectiveCollectives || []).map(c => ({ id: c.collective_id, name: c.name, role: c.role }));
  const selected = collectives.find(c => c.id === collectiveId);
  // A contributor's document is created as their own and then offered to the collective
  const isContributor = !!(collectiveId && selected?.role !== 'owner');
  const ownerCollectiveId = isContributor ? null : collectiveId;
  const gate = useFeatureGate('document_create', { inCollective: !!collectiveId });
  const prefix = isDemoMode ? '/demo' : '';

  const offerToCollective = async (type, id) => {
    if (!isContributor) return;
    await apiFetch('/api/transfer-requests', { quiet: true,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document_type: type, document_id: id, collective_id: collectiveId }),
    });
  };

  // Switch to the workspace the document lives in, then open it
  const open = (path) => {
    if (ownerCollectiveId !== activeCollectiveId) setActiveContext(ownerCollectiveId);
    router.push(`${prefix}${path}`);
  };

  const close = inPlace?.onClose ?? (() => (window.history.length > 1 ? router.back() : router.push(`${prefix}/dashboard`)));

  // Opened from a project card's "+": the card already says which project, client and workspace
  const card = params.get('from') === 'card'
    ? { name: params.get('title') || '', clientId: params.get('client') || '' }
    : null;

  return {
    card, params, collectives, collectiveId, setCollectiveId, selected, isContributor, ownerCollectiveId,
    gate, prefix, offerToCollective, open, close,
  };
}
