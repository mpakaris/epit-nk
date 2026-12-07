'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import PageHeader from '@/components/mobile/pods/PageHeader';
import PodList from '@/components/mobile/pods/PodList';
import Dock from '@/components/mobile/pods/Dock';
import { NotifSheet, MenuSheet } from '@/components/mobile/pods/Sheets';

const ACCENT  = '#0A7F72';
const CARD_SH = 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)';

const PRECHECK_COLOR = {
  bg: '#0891B2', deep: '#0C2A36', fg: '#FFFFFF',
  soft: 'rgba(255,255,255,0.8)', glass: 'rgba(255,255,255,0.15)',
  glow: 'rgba(255,255,255,0.08)', plusBg: '#0891B2', plusFg: '#FFFFFF',
};

function statusChip(status) {
  if (status === 'submitted') return { label: 'Kitöltve',   bg: '#D1FAF4', fg: '#065F46' };
  if (status === 'closed')    return { label: 'Lezárva',    bg: '#F1F1F3', fg: '#5A5F68' };
  return                               { label: 'Várakozik', bg: '#FFF7ED', fg: '#B45309' };
}

export default function ElozetesekMobile() {
  const t  = useTranslations('mobilePods');
  const tP = useTranslations('preCheck');
  const router = useRouter();
  const {
    collectives, isDemoMode, currentUser, dataReady,
    activeCollectiveId, setActiveContext, logout,
  } = useApp();

  const p = path => isDemoMode ? `/demo${path}` : path;

  const [activePodId, setActivePodId]   = useState('personal');
  const [podSwitching, setPodSwitching] = useState(false);
  const [preChecks, setPreChecks]       = useState([]);
  const [loading, setLoading]           = useState(false);
  const [search, setSearch]             = useState('');
  const [filter, setFilter]             = useState('all'); // all | pending | submitted
  const [visibleCount, setVisibleCount] = useState(5);
  const [sheet, setSheet]     = useState(null);
  const [notifList]           = useState([]);
  const [notifUnread]         = useState(0);

  const autoOpenedRef = useRef(false);

  const workspaces = [
    {
      id: 'personal', isPersonal: true,
      name: t('personal'), sub: t('personalSub'),
      colors: PERSONAL_COLOR,
    },
    ...(collectives || []).map(col => ({
      id: col.collective_id,
      isPersonal: false,
      name: col.name,
      sub: `${t('collective')} · ${col.role === 'owner' ? t('roleOwner') : col.role === 'admin' ? t('roleAdmin') : t('roleContributor')}`,
      colors: podColor(col.collective_id),
      canCreate: col.role === 'owner' || col.role === 'admin',
    })),
  ];

  // Auto-open first pod
  useEffect(() => {
    if (!autoOpenedRef.current && workspaces.length > 0 && dataReady) {
      autoOpenedRef.current = true;
      setActivePodId(workspaces[0].id);
    }
  }, [dataReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load all pre-checks once
  useEffect(() => {
    if (!dataReady || isDemoMode) return;
    setLoading(true);
    fetch('/api/pre-checks?all=1')
      .then(r => r.ok ? r.json() : { pre_checks: [] })
      .then(d => setPreChecks(d.pre_checks || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [dataReady, isDemoMode]);

  const handleActivate = useCallback((id) => {
    if (id === activePodId) return;
    setActivePodId(id);
    setVisibleCount(5);
  }, [activePodId]);

  useEffect(() => { setVisibleCount(5); }, [search, filter]);

  const activeColors = workspaces.find(w => w.id === activePodId)?.colors || PERSONAL_COLOR;

  return (
    <div className="pod-screen" style={{ position: 'relative', minHeight: 'var(--100vh, 100dvh)', background: 'var(--m-canvas)' }}>
      <PageHeader
        onNotifications={() => setSheet('notifications')}
        onMenu={() => setSheet('menu')}
        notifCount={notifUnread}
      />

      <div style={{ padding: 'calc(env(safe-area-inset-top) + 66px) 16px 170px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <PodList
          workspaces={workspaces}
          activeId={activePodId}
          onActivate={handleActivate}
          loadingId={podSwitching ? activePodId : null}
          moduleLabel={tP('listSectionTitle')}
          onBack={() => router.push(p('/dashboard'))}
          renderBody={(ws) => {
            const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
            const q = norm(search);

            const wsPreChecks = preChecks
              .filter(pc => ws.isPersonal ? !pc.collective_id : pc.collective_id === ws.id)
              .filter(pc => filter === 'all' || pc.status === filter)
              .filter(pc => !q || norm(pc.title).includes(q) || norm(pc.contact_email).includes(q) || norm(pc.contact_phone).includes(q) || norm(pc.contact_name).includes(q))
              .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            const allWs = preChecks.filter(pc => ws.isPersonal ? !pc.collective_id : pc.collective_id === ws.id);
            const counts = {
              all:       allWs.length,
              submitted: allWs.filter(p => p.status === 'submitted').length,
              pending:   allWs.filter(p => p.status === 'pending').length,
            };

            if (loading) return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[1, 0.7].map((_, i) => (
                  <div key={i} style={{ height: 140, borderRadius: 22, background: 'rgba(14,17,22,0.08)', animation: 'pulse 1.5s ease-in-out infinite', animationDelay: `${i * 100}ms` }} />
                ))}
              </div>
            );

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Search */}
                <label style={{ position: 'relative', display: 'block' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5A5F68" strokeWidth="2.2" strokeLinecap="round" style={{ position: 'absolute', left: 16, top: '50%', marginTop: -9, pointerEvents: 'none' }} aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                  <input type="search" value={search} onChange={e => setSearch(e.target.value)}
                    placeholder="Keresés…"
                    style={{ width: '100%', boxSizing: 'border-box', height: 48, border: 0, borderRadius: 24, background: '#fff', paddingLeft: 46, paddingRight: 16, fontSize: 16, fontWeight: 500, color: 'var(--m-ink)', boxShadow: '0 1px 0 rgba(14,17,22,0.05), 0 8px 16px -10px rgba(14,17,22,0.3)', outline: 'none' }} />
                </label>

                {/* Filter chips */}
                <div style={{ display: 'flex', gap: 8 }}>
                  {[
                    { key: 'all',       label: `Összes (${counts.all})` },
                    { key: 'submitted', label: `Kitöltve (${counts.submitted})` },
                    { key: 'pending',   label: `Várakozik (${counts.pending})` },
                  ].map(({ key, label }) => (
                    <button key={key} type="button" onClick={() => setFilter(key)}
                      style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 18, background: filter === key ? ACCENT : '#fff', color: filter === key ? '#fff' : '#5A5F68', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: filter === key ? 'none' : '0 1px 0 rgba(14,17,22,0.06), 0 4px 10px -6px rgba(14,17,22,0.3)' }}>
                      {label}
                    </button>
                  ))}
                </div>

                {/* Empty */}
                {wsPreChecks.length === 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '28px 0', gap: 10 }}>
                    <span style={{ fontFamily: "'Bricolage Grotesque',sans-serif", fontSize: 17, fontWeight: 700, color: 'var(--m-ink)', textAlign: 'center' }}>
                      {search || filter !== 'all' ? 'Nincs találat' : 'Még nincs előzetes kérdőív'}
                    </span>
                    {!search && filter === 'all' && (
                      <button type="button" onClick={() => router.push(p('/felmeres/uj?mode=precheck'))}
                        style={{ height: 44, padding: '0 18px', border: 0, borderRadius: 22, background: ACCENT, color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                        Új előzetes
                      </button>
                    )}
                  </div>
                )}

                {/* Cards */}
                {wsPreChecks.slice(0, visibleCount).map(pc => {
                  const chip = statusChip(pc.status);
                  const isSubmitted = pc.status === 'submitted';
                  const images = (pc.pre_check_media || []).filter(m => m.mime_type?.startsWith('image/'));
                  const hasImages = images.length > 0;
                  const GRADS = [
                    'linear-gradient(135deg,#D8C7B1,#B09A7F)',
                    'linear-gradient(135deg,#C9CFDB,#9AA3B5)',
                    'linear-gradient(135deg,#BFC8C4,#8FA19B)',
                  ];
                  return (
                    <article key={pc.id} style={{ position: 'relative', overflow: 'hidden', borderRadius: 24, background: '#fff', boxShadow: CARD_SH }}>
                      {/* Photo strip */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2, height: 72 }}>
                        {[0, 1, 2].map(i => {
                          const img = images[i];
                          return (
                            <span key={i} style={{
                              background: img ? `url(${img.public_url}) center/cover` : GRADS[(pc.id.charCodeAt(i % pc.id.length) + i) % GRADS.length],
                              display: 'block',
                            }} />
                          );
                        })}
                        {/* Media count badge */}
                        {(pc.pre_check_media || []).length > 0 && (
                          <span style={{ position: 'absolute', right: 10, bottom: 78, height: 22, padding: '0 8px', borderRadius: 11, background: 'rgba(14,17,22,0.75)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
                            {(pc.pre_check_media || []).length}
                          </span>
                        )}
                      </div>

                      {/* Body */}
                      <button type="button" onClick={() => router.push(p(`/elozetesek/${pc.id}`))}
                        style={{ width: '100%', boxSizing: 'border-box', padding: '12px 16px 14px', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <span style={{ fontSize: 16, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', gap: 6, paddingRight: 20 }}>
                          {pc.title}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#5A5F68', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {pc.contact_email || pc.contact_phone || '—'}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ height: 20, padding: '0 9px', borderRadius: 10, background: chip.bg, color: chip.fg, fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center' }}>{chip.label}</span>
                          <span style={{ fontSize: 11, color: '#B9B5AA', fontWeight: 600 }}>
                            {new Date(pc.submitted_at || pc.created_at).toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </button>

                    </article>
                  );
                })}

                {wsPreChecks.length > visibleCount && (
                  <button type="button" onClick={() => setVisibleCount(c => c + 5)}
                    style={{ height: 48, border: 0, borderRadius: 24, background: '#fff', color: 'var(--m-ink)', fontSize: 14, fontWeight: 700, cursor: 'pointer', boxShadow: '0 1px 0 rgba(14,17,22,0.06), 0 4px 10px -6px rgba(14,17,22,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                    Továbbiak betöltése ({wsPreChecks.length - visibleCount})
                  </button>
                )}

              </div>
            );
          }}
        />
      </div>

      <div aria-hidden="true" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 10, height: 130, background: 'linear-gradient(to top, var(--m-canvas) 55%, rgba(237,235,229,0))', pointerEvents: 'none' }} />

      <Dock
        onCreatePress={() => router.push(p('/felmeres/uj?mode=precheck'))}
        activePodColor={PRECHECK_COLOR}
        activePodName={tP('listSectionTitle')}
        activeTab="prechecks"
      />

      {sheet === 'notifications' && (
        <NotifSheet notifications={notifList} onMarkRead={() => {}} onMarkAllRead={() => {}} onClose={() => setSheet(null)} />
      )}
      {sheet === 'menu' && (
        <MenuSheet profile={currentUser} subscriptionLabel="" onLogout={() => { setSheet(null); logout(); }} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}
