'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import useClientRights from '@/hooks/useClientRights';
import ClientOwnerOnly from '@/components/ClientOwnerOnly';
import ClientSelect from '@/components/ClientSelect';
import NewClientModal from '@/components/NewClientModal';

export default function ClientField({ collectiveId, value, onChange }) {
  const t = useTranslations('surveys');
  const { clients = [] } = useApp();
  const canSetClient = useClientRights(collectiveId, onChange);
  const [adding, setAdding] = useState(false);

  return (
    <div className="dk-cr-field">
      <span>{t('clientLabel')}</span>
      {canSetClient ? (
        <div className="dk-cr-row">
          <ClientSelect className="dk-input" value={value} onChange={e => onChange(e.target.value)} clients={clients} style={{ flex: 1 }} />
          <button type="button" className="dk-btn dk-btn-dark dk-cr-plus" onClick={() => setAdding(true)} aria-label={t('newClientButton')}>
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      ) : <ClientOwnerOnly />}
      <NewClientModal isOpen={adding} onClose={() => setAdding(false)} onCreated={c => onChange(c.id)} />
    </div>
  );
}
