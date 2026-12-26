'use client';

import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import { buildProjectGroups } from '@/lib/projectGroups';
import { quoteTotals, quoteItems } from '@/lib/projectSearch';
import PodProjects, { EMPTY_FILTER } from './PodProjects';
import { apiFetch } from '@/lib/apiFetch';

const STRIP_GAP = 8;    // gap between pods in the stack

export default function PodStack({ workspaces, activeId, onActivate, onCreateIn, userCurrency, quoteEntries = [], quoteSections = [], preChecks = [], jobs = [], onRenamed }) {
  const t = useTranslations('mobilePods');
  const tColl = useTranslations('collectives');
  const router = useRouter();
  const {  } = useApp();
  const p = (path) => path;

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(EMPTY_FILTER);
  const [elsewhere, setElsewhere] = useState(null); // every workspace's documents, for search hints

  // Opening a pod closes the one above it, which can push the new one off the screen
  const tapped = useRef(null);
  const openRef = useRef(null);
  const activate = (id) => { tapped.current = id; onActivate(id); };
  useLayoutEffect(() => {
    if (tapped.current !== activeId) return;
    tapped.current = null;
    const el = openRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }, [activeId]);

  const searching = !!query.trim();
  useEffect(() => {
    if (!searching || elsewhere || workspaces.length < 2) return;
    apiFetch('/api/workspace/combined')
      .then(res => (res.ok ? res.json() : null))
      .then(data => data && setElsewhere(data))
      .catch(() => {});
  }, [searching, elsewhere, workspaces.length]);

  const items = useMemo(() => quoteItems(quoteEntries, quoteSections), [quoteEntries, quoteSections]);

  const openDoc = (route, id) => router.push(p(`/${route}/${id}`));

  return (
    <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: STRIP_GAP }}>
      <style>{`@keyframes pod-spin { to { transform: rotate(360deg); } }`}</style>
      {workspaces.map((ws) => {
        const isActive = ws.id === activeId;
        const wsStatus      = ws.status || 'active';
        const isNotActivated = wsStatus === 'not_activated';
        const isFrozen       = wsStatus === 'frozen';
        const colors = ws.isPersonal ? PERSONAL_COLOR : podColor(ws._colorSlot ?? ws.id);
        const { bg, deep, fg, soft, glass, glow } = colors;

        const wsLoading = !!ws.isLoading;
        const preChecksOf = (w) => preChecks.filter(pc => (w.isPersonal ? !pc.collective_id : pc.collective_id === w.id));
        const groups  = buildProjectGroups({ ...ws, preChecks: preChecksOf(ws), jobs });
        const nActive = groups.filter(g => !g.closed).length;
        const totals = isActive ? quoteTotals(ws.quotes || [], quoteEntries) : {};
        const others = !isActive || !elsewhere ? [] : workspaces.filter(w => w.id !== ws.id).map(w => {
          const inW = (d) => (w.isPersonal ? !d.collective_id : d.collective_id === w.id);
          const source = w.isPersonal ? elsewhere.personal : elsewhere.shared;
          return {
            id: w.id, name: w.name,
            groups: buildProjectGroups({ surveys: source.surveys.filter(inW), quotes: source.quotes.filter(inW), projects: source.projects.filter(inW), preChecks: preChecksOf(w), clients: ws.clients, jobs }),
          };
        });
        const memberInitials = (ws.members || []).slice(0, 3).map(m => (m.display_name || m.email || '?').slice(0, 2).toUpperCase());

        return (
          <section
            key={ws.id}
            ref={isActive ? openRef : null}
            style={{
              flexShrink: 0, boxSizing: 'border-box',
              // clip, not hidden: the search row inside has to stay sticky
              overflow: 'clip', borderRadius: 28,
              // Room for the compact header when the pod is scrolled into view
              scrollMarginTop: 'calc(env(safe-area-inset-top) + 56px)',
              background: deep, color: '#FFFFFF',
              boxShadow: '0 24px 40px -24px rgba(14,17,22,0.5)',
              opacity: isNotActivated ? 0.65 : 1,
            }}
          >
            {/* Pod strip / header */}
            <div style={{ position: 'relative', height: 64, overflow: 'hidden', background: bg, color: fg }}>
              {/* Glow circle */}
              <span aria-hidden="true" style={{ position: 'absolute', right: -90, top: -130, width: 280, height: 280, borderRadius: 140, background: glow, pointerEvents: 'none' }} />
              <button
                onClick={() => {
                  if (!isActive) { activate(ws.id); setQuery(''); setFilter(EMPTY_FILTER); }
                }}
                aria-label={`${ws.name} ${t('open')}`}
                aria-pressed={isActive}
                style={{ position: 'relative', width: '100%', height: 64, boxSizing: 'border-box', padding: '0 16px 0 14px', border: 0, background: 'transparent', color: 'inherit', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', cursor: isActive ? 'default' : 'pointer' }}
              >
                <span style={{ position: 'relative', flexShrink: 0, width: 42, height: 42, borderRadius: 21, background: glass, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {ws.isPersonal ? (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>
                  ) : (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 2.9-6 6.5-6s6.5 2.5 6.5 6M16 5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.6 3.5 6"/></svg>
                  )}
                  {(isNotActivated || isFrozen) && (
                    <span aria-hidden="true" style={{ position: 'absolute', bottom: -2, right: -2, width: 18, height: 18, borderRadius: 9, background: isNotActivated ? '#B45309' : '#B71C1C', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${bg}` }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                    </span>
                  )}
                </span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <span style={{ fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ws.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: soft }}>{ws.sub}</span>
                </span>
                <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', paddingLeft: 8 }}>
                  {memberInitials.map((ini, idx) => (
                    <span key={idx} style={{ width: 30, height: 30, marginLeft: -9, borderRadius: 15, background: '#FFFFFF', color: 'var(--m-ink)', border: `2px solid ${bg}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>{ini}</span>
                  ))}
                  {!isActive && !wsLoading && (
                    <span style={{ marginLeft: memberInitials.length > 0 ? 8 : 0, minWidth: 26, height: 26, padding: '0 8px', boxSizing: 'border-box', borderRadius: 13, background: '#FFFFFF', color: 'var(--m-ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700 }}>
                      {nActive}
                    </span>
                  )}
                </span>
              </button>
            </div>

            {/* Pod body (only the open pod) */}
            {isActive && (
            <div style={{
              boxSizing: 'border-box', background: deep, padding: '16px 12px 20px',
              display: 'flex', flexDirection: 'column', gap: 10,
            }}>
              {/* Frozen workspace notice */}
              {isFrozen && (
                <div style={{
                  borderRadius: 16, padding: '14px 16px',
                  background: 'rgba(183,28,28,0.18)',
                  border: '1px solid rgba(183,28,28,0.4)',
                  display: 'flex', alignItems: 'center', gap: 12,
                }}>
                  <div style={{ width: 36, height: 36, borderRadius: 12, flexShrink: 0, background: 'rgba(183,28,28,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F87171" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
                  </div>
                  <div style={{ flex: 1, fontSize: 13, fontWeight: 700, color: '#F87171', lineHeight: 1.35 }}>
                    {tColl('frozenBannerTitle')}
                  </div>
                  {ws.role === 'owner' && (
                    <button
                      onClick={() => router.push(p('/elofizetes'))}
                      style={{ flexShrink: 0, height: 36, padding: '0 14px', border: 0, borderRadius: 18, background: '#B71C1C', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
                    >
                      {tColl('frozenBannerBtn')}
                    </button>
                  )}
                </div>
              )}

              {/* Projects */}
              {wsLoading ? (
                <div style={{ padding: '32px 0', display: 'flex', justifyContent: 'center' }}>
                  <span role="status" aria-label={t('pipeline.loading')} style={{ width: 24, height: 24, border: '3px solid rgba(255,255,255,0.35)', borderTopColor: '#fff', borderRadius: '50%', animation: 'pod-spin 0.7s linear infinite' }} />
                </div>
              ) : (
                <PodProjects
                  onRenamed={onRenamed}
                  key={ws.id}
                  ws={ws}
                  groups={groups}
                  query={query}
                  setQuery={setQuery}
                  filter={filter}
                  setFilter={setFilter}
                  totals={totals}
                  items={items}
                  userCurrency={userCurrency}
                  others={others}
                  onJump={(id) => { activate(id); setFilter(EMPTY_FILTER); }}
                  onOpenDoc={openDoc}
                  onCreate={ws.canCreate !== false ? () => onCreateIn?.(ws.id, 'survey') : null}
                  createColors={colors}
                />
              )}

              {/* My Website, one per workspace */}
                <button
                  onClick={() => router.push(p('/weboldalam'))}
                  style={{ width: '100%', height: 50, flexShrink: 0, border: 0, borderRadius: 25,
                    background: 'rgba(255,255,255,0.14)', color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: 8, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
                  </svg>
                  {t('myWebsite')}
                </button>
            </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
