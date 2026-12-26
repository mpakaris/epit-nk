'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import Sheet from '@/components/mobile/Sheet';
import QuickClientSheet from '@/app/[locale]/ajanlatok/mobile/QuickClientSheet';
import { LIMIT } from '@/lib/textLimits';

const row = { flexShrink: 0, minHeight: 56, border: 0, borderRadius: 20, padding: '8px 16px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', textAlign: 'left', cursor: 'pointer', background: 'var(--m-card)', color: 'var(--m-ink)', fontSize: 16, fontWeight: 700 };

// Choose the client of a project (mobile). `current` and `locked` describe what it has now.
export default function ProjectClientSheet({ current, locked, saving, onChoose, onClose }) {
  const t = useTranslations('mobilePods');
  const { clients = [], currentUser, createClient, isDemoMode } = useApp();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const q = query.trim().toLowerCase();
  // Only your own clients can be put on a project
  const own = clients.filter(c => !c.deleted_at && (isDemoMode || c.owner_id === currentUser?.id)
    && (!q || `${c.name} ${c.email || ''}`.toLowerCase().includes(q)));

  return (
    // Opened from inside the dark project pod: bring the colours, or the text inherits white
    <div className="m-root" style={{ display: 'contents', color: 'var(--m-ink)' }}>
      {creating ? (
        <QuickClientSheet createClient={createClient} onCreated={onChoose} onBack={() => setCreating(false)} onClose={onClose} />
      ) : (
        <Sheet onClose={saving ? undefined : onClose} title={t('pipeline.client')} ariaLabel={t('pipeline.client')} maxHeight="92svh">
          {current && (
            <div style={{ ...row, cursor: 'default', background: 'var(--m-sheet-btn)' }}>
              {current.name}
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{current.email}</span>
            </div>
          )}
          {locked ? (
            <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-ink-2)' }}>{t('pipeline.clientLocked')}</span>
          ) : (
            <>
              <input maxLength={LIMIT.search} type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('pipeline.clientSearch')} aria-label={t('pipeline.clientSearch')}
                style={{ flexShrink: 0, boxSizing: 'border-box', width: '100%', height: 52, border: 0, borderRadius: 26, padding: '0 18px', fontSize: 16, background: 'var(--m-card)', color: 'var(--m-ink)' }} />
              {own.filter(c => c.id !== current?.id).map(c => (
                <button key={c.id} type="button" disabled={saving} onClick={() => onChoose(c)} style={row}>
                  {c.name}
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--m-ink-2)' }}>{c.email}</span>
                </button>
              ))}
              <button type="button" disabled={saving} onClick={() => setCreating(true)} style={{ ...row, alignItems: 'center', background: 'var(--m-ink)', color: '#fff' }}>
                {t('pipeline.clientNew')}
              </button>
            </>
          )}
        </Sheet>
      )}
    </div>
  );
}
