'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import Modal from '@/components/Modal';
import NewClientModal from '@/components/NewClientModal';

// Choose the client of a project (desktop)
export default function ProjectClientModal({ current, locked, saving, onChoose, onClose }) {
  const t = useTranslations('mobilePods');
  const { clients = [], currentUser, createClient, isDemoMode } = useApp();
  const [id, setId] = useState('');
  const [creating, setCreating] = useState(false);

  const own = clients.filter(c => !c.deleted_at && (isDemoMode || c.owner_id === currentUser?.id) && c.id !== current?.id);

  if (creating) {
    return <NewClientModal isOpen onClose={() => setCreating(false)} onCreate={async (fields) => { const c = await createClient({ ...fields }); setCreating(false); await onChoose(c); }} />;
  }

  return (
    <Modal isOpen onClose={() => !saving && onClose()} title={t('pipeline.client')}>
      <form onSubmit={e => { e.preventDefault(); const c = own.find(x => x.id === id); if (c) onChoose(c); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {current && <b>{[current.name, current.email].filter(Boolean).join(' · ')}</b>}
        {locked ? <span className="dk-m">{t('pipeline.clientLocked')}</span> : (
          <>
            <select className="dk-input" autoFocus value={id} onChange={e => setId(e.target.value)} aria-label={t('pipeline.client')}>
              <option value="">{t('pipeline.clientChoose')}</option>
              {own.map(c => <option key={c.id} value={c.id}>{[c.name, c.email].filter(Boolean).join(' · ')}</option>)}
            </select>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="dk-btn dk-btn-l" onClick={() => setCreating(true)}>{t('pipeline.clientNew')}</button>
              <button type="submit" className="dk-btn dk-btn-dark" disabled={saving || !id}>{t('pipeline.save')}</button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
