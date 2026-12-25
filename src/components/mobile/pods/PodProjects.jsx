'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatMoney } from '@/lib/constants';
import { searchProjects, groupDocs, resultCount, isFiltering, EMPTY_FILTER } from '@/lib/projectSearch';
import Sheet from '@/components/mobile/Sheet';
import ProjectCard from './ProjectCard';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import BottomSheet from '@/components/mobile/BottomSheet';
import { AlertModal } from '@/components/Modal';
import { newDocumentPath } from '@/lib/cardSteps';

const PAGE_FIRST = 3;    // projects shown by default
const PAGE_FOUND = 10;   // when searching or filtering
const PAGE_MORE  = 7;

const OPTIONS = [
  { type: 'all' },
  { type: 'precheck' },
  { type: 'survey' },
  { type: 'quote' },
  ...['draft', 'sent', 'accepted', 'rejected'].map(status => ({ type: 'quote', status })),
  { type: 'project' },
  { type: 'closed' },
];

const wide = { width: '100%', minHeight: 52, flexShrink: 0, border: 0, borderRadius: 26, background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 15, fontWeight: 700, cursor: 'pointer' };
const pill = { minHeight: 44, flexShrink: 0, padding: '0 14px', borderRadius: 22, border: 0, background: 'var(--m-sheet-btn)', color: 'var(--m-ink)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', textDecoration: 'none', cursor: 'pointer' };

// The open pod's body: search, filter menu and project cards
export default function PodProjects({
  ws, groups, query, setQuery, filter, setFilter, totals, items, userCurrency,
  others, onJump, onOpenDoc, onCreate, createColors, onRenamed,
}) {
  const t = useTranslations('mobilePods');
  const { impersonating, isDemoMode } = useApp();
  const router = useRouter();
  const [extra, setExtra] = useState(0);
  const [openKey, setOpenKey] = useState(null);
  const [menu, setMenu] = useState(false);
  const [cardMenu, setCardMenu] = useState(null); // group
  const [renaming, setRenaming] = useState(null); // { group, title }
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState({ open: false, message: '', type: 'error' });

  // Contributors cannot create or rename, and a frozen or inactive collective takes no changes
  const canChange = !impersonating && ws.canCreate !== false && (ws.status || 'active') === 'active';

  // In a collective only its owner renames
  const canRename = canChange && (ws.isPersonal || ws._role === 'owner');

  const add = (group, step) => {
    if (step === 'followUp') { setAlert({ open: true, message: t('pipeline.add.later'), type: 'warning' }); return; }
    const survey = group.surveys[0];
    const quote = group.quotes[0];
    const path = newDocumentPath(step, {
      title: group.title,
      jobId: group.jobId,
      collectiveId: ws.isPersonal ? null : ws.id,
      clientId: quote?.client_id || survey?.client_id,
      surveyId: survey?.id,
      quoteId: quote?.id,
    });
    router.push(`${isDemoMode ? '/demo' : ''}${path}`);
  };

  const rename = async () => {
    setSaving(true);
    const res = await fetch(`/api/jobs/${renaming.group.jobId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: renaming.title }),
    }).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      const { error } = (await res?.json().catch(() => null)) || {};
      setAlert({ open: true, message: error || t('pipeline.renameFailed'), type: 'error' });
      return;
    }
    setRenaming(null);
    onRenamed?.();
  };

  const context = { clients: ws.clients || [], items, totals };
  const found = searchProjects(groups, { ...context, query, filter });
  const filtering = isFiltering(query, filter);
  const searching = !!query.trim();
  const limit = (filtering ? PAGE_FOUND : PAGE_FIRST) + extra;
  const shown = found.slice(0, limit);
  const hidden = found.length - shown.length;
  const nActive = groups.filter(g => !g.closed).length;

  const hitIds = searching ? [...new Set(found.map(r => r.match.clientId).filter(Boolean))].slice(0, 2) : [];
  const clientHits = hitIds.map(id => ({
    client: (ws.clients || []).find(c => c.id === id),
    count: groups.filter(g => groupDocs(g).some(d => d.client_id === id)).length,
  })).filter(h => h.client);

  const optionLabel = ({ type, status }) => {
    if (status) return t(`quoteStatus.${status}`);
    if (type === 'all') return t('pipeline.filterAll');
    if (type === 'closed') return t('pipeline.badge.closed');
    return t(`pipeline.step.${type}`);
  };
  const isSelected = (o) => o.type === filter.type && (o.status || 'all') === filter.status;
  const selected = OPTIONS.find(isSelected);
  const choose = (o) => { setFilter({ type: o.type, status: o.status || 'all' }); setExtra(0); setMenu(false); };

  const count = resultCount(found, filter);
  const countKey = { precheck: 'prechecks', quote: 'quotes', survey: 'surveys', closed: 'closed' }[filter.type] || (searching ? 'results' : null);
  const sum = filter.type === 'quote'
    ? found.reduce((s, r) => s + r.docs.reduce((n, d) => n + (totals[d.id] || 0), 0), 0)
    : 0;

  return (
    <>
      {groups.length > 0 && (
        <div style={{ position: 'sticky', top: -16, zIndex: 2, flexShrink: 0, margin: '-16px -12px -2px', padding: '16px 12px 8px', background: 'inherit', display: 'flex', gap: 6 }}>
          <input
            type="search"
            value={query}
            onChange={e => { setQuery(e.target.value); setExtra(0); }}
            placeholder={t('pipeline.search')}
            aria-label={t('pipeline.search')}
            style={{ flex: 1, minWidth: 0, boxSizing: 'border-box', height: 52, border: 0, borderRadius: 26, padding: '0 18px', fontSize: 16, background: 'var(--m-card)', color: 'var(--m-ink)' }}
          />
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-haspopup="dialog"
            style={{ flexShrink: 0, height: 52, maxWidth: '45%', padding: '0 16px', border: 0, borderRadius: 26, fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', background: filter.type === 'all' ? 'rgba(255,255,255,0.16)' : 'var(--m-card)', color: filter.type === 'all' ? '#fff' : 'var(--m-ink)' }}
          >
            {filter.type === 'all' ? t('pipeline.filter') : optionLabel(selected)} ▾
          </button>
        </div>
      )}

      {clientHits.map(({ client, count: n }) => (
        <div key={client.id} style={{ display: 'flex', alignItems: 'center', gap: 8, borderRadius: 20, padding: '8px 8px 8px 16px', background: 'var(--m-card)', color: 'var(--m-ink)' }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: 'var(--m-ink-2)' }}>
            <b style={{ display: 'block', fontSize: 15, color: 'var(--m-ink)', overflowWrap: 'anywhere' }}>{client.name}</b>
            {t('pipeline.clientProjects', { count: n })}
          </div>
          {query.trim() !== client.name && <button type="button" style={pill} onClick={() => setQuery(client.name)}>{t('pipeline.onlyClient')}</button>}
          {client.phone && <a style={pill} href={`tel:${client.phone.replace(/\s/g, '')}`}>{t('pipeline.call')}</a>}
        </div>
      ))}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '0 4px', fontSize: 13, fontWeight: 700, color: 'rgba(255,255,255,0.82)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {countKey ? t(`pipeline.count.${countKey}`, { count }) : `${filtering ? count : nActive} ${t('activeProjects')}`}
          {filter.type !== 'all' && (
            <button type="button" onClick={() => choose({ type: 'all' })} style={{ minHeight: 44, margin: '-12px 0', padding: '0 8px', border: 0, background: 'transparent', color: '#fff', fontSize: 13, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}>
              {t('pipeline.reset')}
            </button>
          )}
        </span>
        {sum > 0 && <span>{formatMoney(sum, userCurrency)}</span>}
      </div>

      {shown.map(({ group, match, docs }) => (
        <ProjectCard
          key={group.key}
          group={group}
          address={searching ? match.address : ''}
          docs={openKey === group.key ? groupDocs(group) : (filtering ? docs : [])}
          found={match.docs}
          totals={totals}
          userCurrency={userCurrency}
          expanded={openKey === group.key}
          onToggle={() => setOpenKey(k => (k === group.key ? null : group.key))}
          onOpenDoc={onOpenDoc}
          onAdd={canChange ? (step) => add(group, step) : null}
          onMenu={canRename && group.jobId && !group.locked ? () => setCardMenu(group) : null}
        />
      ))}

      {found.length === 0 && (
        <div style={{ padding: '20px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center', fontSize: 14, color: 'rgba(255,255,255,0.82)' }}>
          {filtering ? t('pipeline.noResults') : t('pipeline.empty')}
          {!filtering && onCreate && (
            <button type="button" onClick={onCreate} style={{ minHeight: 48, padding: '0 20px', border: 0, borderRadius: 24, background: createColors.plusBg, color: createColors.plusFg, fontSize: 15, fontWeight: 700, cursor: 'pointer' }}>
              {t('pipeline.firstSurvey')}
            </button>
          )}
        </div>
      )}

      {hidden > 0 && (
        <button type="button" style={wide} onClick={() => setExtra(n => n + PAGE_MORE)}>
          {t('showMoreItems', { count: Math.min(PAGE_MORE, hidden) })}
        </button>
      )}

      {searching && others.map(o => {
        const n = searchProjects(o.groups, { ...context, query, filter }).length;
        return n > 0 && (
          <button key={o.id} type="button" style={wide} onClick={() => onJump(o.id)}>
            {t('pipeline.elsewhere', { count: n, name: o.name })} →
          </button>
        );
      })}

      <BottomSheet isOpen={!!cardMenu} onClose={() => setCardMenu(null)} title={cardMenu?.title} onRename={() => setRenaming({ group: cardMenu, title: cardMenu.title })} />

      {renaming && (
        <Sheet onClose={saving ? undefined : () => setRenaming(null)} title={t('pipeline.renameTitle')} ariaLabel={t('pipeline.renameTitle')}>
          <input
            autoFocus
            value={renaming.title}
            onChange={e => setRenaming(r => ({ ...r, title: e.target.value }))}
            maxLength={200}
            aria-label={t('pipeline.renameTitle')}
            style={{ width: '100%', boxSizing: 'border-box', minHeight: 56, border: 0, borderRadius: 20, padding: '0 16px', fontSize: 17, background: 'var(--m-card)', color: 'var(--m-ink)' }}
          />
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--m-ink-2)' }}>{t('pipeline.renameNote')}</span>
          <button type="button" disabled={saving || !renaming.title.trim()} onClick={rename} style={{ minHeight: 60, border: 0, borderRadius: 30, background: 'var(--m-ink)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', opacity: saving || !renaming.title.trim() ? 0.45 : 1 }}>
            {t('pipeline.save')}
          </button>
        </Sheet>
      )}

      <AlertModal isOpen={alert.open} onClose={() => setAlert(a2 => ({ ...a2, open: false }))} message={alert.message} type={alert.type} />

      {menu && (
        <Sheet onClose={() => setMenu(false)} title={t('pipeline.filter')} ariaLabel={t('pipeline.filter')}>
          {OPTIONS.map(o => {
            const value = { type: o.type, status: o.status || 'all' };
            const on = isSelected(o);
            return (
              <button
                key={`${o.type}-${o.status || ''}`}
                type="button"
                aria-pressed={on}
                onClick={() => choose(o)}
                style={{ flexShrink: 0, minHeight: o.status ? 48 : 52, marginLeft: o.status ? 24 : 0, border: 0, borderRadius: 18, padding: '0 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: o.status ? 15 : 16, fontWeight: o.status ? 600 : 700, background: on ? 'var(--m-ink)' : 'var(--m-card)', color: on ? '#fff' : 'var(--m-ink)', cursor: 'pointer' }}
              >
                <span>{optionLabel(o)}</span>
                <span>{resultCount(searchProjects(groups, { ...context, query, filter: value }), value)}</span>
              </button>
            );
          })}
        </Sheet>
      )}
    </>
  );
}

export { EMPTY_FILTER };
