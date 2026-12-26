'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Plus, Search } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import UpgradePrompt from '@/components/UpgradePrompt';
import WorkspacePodStack from '@/components/desktop/WorkspacePodStack';
import { LIMIT } from '@/lib/textLimits';
import { apiFetch } from '@/lib/apiFetch';

export const STATUS_KEY = { pending: 'statusPending', submitted: 'statusSubmitted', closed: 'statusClosed' };

export default function PreCheckListDesktop() {
  const t = useTranslations('preCheck');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { activeCollectiveId, isDemoMode, collectives = [] } = useApp();
  const { allowed } = useFeatureGate('pre_check', { inCollective: false });
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const prefix = isDemoMode ? '/demo' : '';

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/pre-checks?all=1', { quiet: true })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) { if (!cancelled) { setRows([]); setError(data.error || tc('genericError')); } return; }
        if (!cancelled) setRows(data.pre_checks || []);
      })
      .catch(() => { if (!cancelled) { setRows([]); setError(tc('genericError')); } });
    return () => { cancelled = true; };
  }, [tc]);

  const q = search.trim().toLowerCase();
  const shown = (rows || [])
    .filter(r => (r.collective_id || null) === (activeCollectiveId || null))
    .filter(r => !q || `${r.title} ${r.contact_name || ''} ${r.contact_email || ''}`.toLowerCase().includes(q));
  const activeRole = collectives.find(c => c.collective_id === activeCollectiveId)?.role;
  const canCreateHere = allowed && (!activeCollectiveId || activeRole === 'owner');

  return (
    <div className="dk-page dk-mod-precheck">
      <header className="dk-mh">
        <span className="dk-gl" aria-hidden="true" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="dk-h1">{t('listSectionTitle')}</h1>
        </div>
        <label style={{ position: 'relative', display: 'block', width: 280 }}>
          <span style={{ position: 'absolute', left: 14, top: 12, color: '#5A5F68', display: 'flex', pointerEvents: 'none' }}><Search size={20} aria-hidden="true" /></span>
          <input type="search" maxLength={LIMIT.search} className="dk-input" value={search} onChange={e => setSearch(e.target.value)} aria-label={t('listSectionTitle')} style={{ paddingLeft: 42, width: '100%', borderRadius: 23, height: 44 }} />
        </label>
        {canCreateHere && (
          <button type="button" className="dk-btn dk-btn-w" onClick={() => router.push(`${prefix}/elozetesek/uj`)}>
            <Plus size={20} aria-hidden="true" /> {t('createOptionLabel')}
          </button>
        )}
        {!allowed && <UpgradePrompt target="premium" variant="inline" />}
      </header>

      <div className="dk-body" style={{ background: 'var(--dk-deep)', padding: '16px 32px 24px' }}>
        <WorkspacePodStack>
          {() => (
            <section className="dk-card" style={{ overflow: 'hidden', paddingBottom: 6 }}>
              {error && <div style={{ padding: 16 }}><span className="dk-error" role="alert">{error}</span></div>}
              {shown.map(r => (
                <button key={r.id} type="button" className="dk-tr dk-sr" style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 130px 130px' }}
                  onClick={() => router.push(`${prefix}/elozetesek/${r.id}`)}>
                  <b style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.title}</b>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.contact_name || r.contact_email || r.contact_phone || '—'}</span>
                  <span><span className="dk-badge">{t(STATUS_KEY[r.status] || 'statusPending')}</span></span>
                  <span className="dk-m">{new Date(r.created_at).toLocaleDateString(locale)}</span>
                </button>
              ))}
              {rows && shown.length === 0 && !error && <div style={{ padding: 32, textAlign: 'center', color: '#5A5F68', fontWeight: 600 }}>{t('listEmpty')}</div>}
              {!rows && <div style={{ padding: 32, display: 'flex', justifyContent: 'center' }}><div className="dk-ws-spinner" /></div>}
            </section>
          )}
        </WorkspacePodStack>
      </div>
    </div>
  );
}
