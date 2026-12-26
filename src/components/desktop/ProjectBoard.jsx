'use client';

import { useContext, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Archive, PenLine, RotateCcw, User } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import Modal, { AlertModal } from '@/components/Modal';
import AftersalesModal from '@/components/desktop/AftersalesModal';
import ProjectClientModal from '@/components/desktop/ProjectClientModal';
import { OpenCreate } from '@/components/desktop/create/createContext';
import useProjectCardActions from '@/hooks/useProjectCardActions';
import ProjectCard from '@/components/desktop/dashboard/ProjectCard';
import { buildProjectGroups } from '@/lib/projectGroups';
import { searchProjects, quoteTotals, quoteItems, isFiltering, EMPTY_FILTER } from '@/lib/projectSearch';
import { formatMoney } from '@/lib/constants';
import { LIMIT } from '@/lib/textLimits';

const PAGE = 12;

const FILTERS = [
  { type: 'all' }, { type: 'precheck' }, { type: 'survey' }, { type: 'quote' },
  ...['draft', 'sent', 'accepted', 'rejected'].map(status => ({ type: 'quote', status })),
  { type: 'project' }, { type: 'closed' },
];

// Project cards of the active workspace (desktop). cardData comes from useCardData.
export default function ProjectBoard({ cardData }) {
  const t = useTranslations('mobilePods');
  const router = useRouter();
  const {
    surveys = [], quotes = [], projects = [], clients = [], collectives = [], quoteEntries = [], quoteSections = [],
    activeCollectiveId, isDemoMode, userCurrency, refreshSupabaseData,
  } = useApp();
  const { preChecks, jobs, reload } = cardData;

  const [query, setQuery] = useState('');
  const [filterIndex, setFilterIndex] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [choose, setChoose] = useState(null);     // { step, docs }
  const [renaming, setRenaming] = useState(null); // { group, title }
  const [menu, setMenu] = useState(null);         // group

  const openCreate = useContext(OpenCreate);
  const col = collectives.find(c => c.collective_id === activeCollectiveId);
  const ws = col
    ? { id: col.collective_id, isPersonal: false, role: col.role, status: col.status, canCreate: col.role === 'owner' }
    : { id: 'personal', isPersonal: true, canCreate: true };
  const inWs = (d) => (col ? d.collective_id === col.collective_id : !d.collective_id);

  const { canChange, canRename, canClose, canAssign, add, rename, setClosed, saving, alert, clearAlert, followUp, closeFollowUp, picking, assignClient, pickClient, closePicker } =
    useProjectCardActions(ws, () => { reload(); refreshSupabaseData?.(); }, openCreate);

  const wsQuotes = quotes.filter(inWs);
  const groups = buildProjectGroups({
    surveys: surveys.filter(inWs), quotes: wsQuotes, projects: projects.filter(inWs),
    preChecks: preChecks.filter(inWs), clients, jobs,
  });
  const totals = quoteTotals(wsQuotes, quoteEntries);
  const items = quoteItems(quoteEntries, quoteSections);
  const chosen = FILTERS[filterIndex];
  const filter = chosen.type === 'all' ? EMPTY_FILTER : { type: chosen.type, status: chosen.status || 'all' };
  const found = searchProjects(groups, { query, filter, clients, items, totals });

  const filterLabel = ({ type, status }) => {
    if (status) return `${t('pipeline.step.quote')}: ${t(`quoteStatus.${status}`)}`;
    if (type === 'all') return t('pipeline.filterAll');
    if (type === 'closed') return t('pipeline.badge.closed');
    return t(`pipeline.step.${type}`);
  };

  const open = (route, id) => router.push(`${isDemoMode ? '/demo' : ''}/${route}/${id}`);
  const tapStep = (step, docs) => (docs.length === 1 ? open(step.route, docs[0].id) : setChoose({ step, docs }));

  const manageable = (g) => (g.jobId || isDemoMode) && !g.locked;
  const assignable = (g) => canAssign && !g.locked && (g.clientJobIds.length > 0 || isDemoMode);
  const hasMenu = (g) => (manageable(g) && (canRename || canClose)) || assignable(g);
  const fromMenu = (run) => () => { const g = menu; setMenu(null); run(g); };
  // Money is only summed while the quote filter is on, as on the phone
  const sum = chosen.type === 'quote'
    ? found.reduce((s, r) => s + r.docs.reduce((n, d) => n + (totals[d.id] || 0), 0), 0)
    : 0;

  const saveName = async (e) => {
    e.preventDefault();
    if (await rename(renaming.group, renaming.title)) setRenaming(null);
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-label={t('pipeline.boardTitle')}>
      <div className="dk-pb-tools">
        <input maxLength={LIMIT.search}
          type="search" className="dk-input dk-pb-search" value={query}
          onChange={e => { setQuery(e.target.value); setLimit(PAGE); }}
          placeholder={t('pipeline.search')} aria-label={t('pipeline.search')}
        />
        <select
          className="dk-input dk-pb-filter" value={filterIndex} aria-label={t('pipeline.filter')}
          onChange={e => { setFilterIndex(Number(e.target.value)); setLimit(PAGE); }}
        >
          {FILTERS.map((f, i) => <option key={i} value={i}>{filterLabel(f)}</option>)}
        </select>
      </div>

      <div className="dk-pb-count">
        <span>{isFiltering(query, filter) ? t('pipeline.count.results', { count: found.length }) : `${groups.filter(g => !g.closed).length} ${t('activeProjects')}`}</span>
        {sum > 0 && <span>{formatMoney(sum, userCurrency)}</span>}
      </div>

      <div className="dk-pb-grid">
        {found.slice(0, limit).map(({ group }) => (
          <ProjectCard
            key={group.key} group={group} canAdd={canChange}
            onStep={tapStep} onAdd={(step) => add(group, step)}
            onMenu={hasMenu(group) ? () => setMenu(group) : null}
          />
        ))}
      </div>

      {found.length === 0 && (
        <div className="dk-pb-empty">{isFiltering(query, filter) ? t('pipeline.noResults') : t('pipeline.empty')}</div>
      )}
      {found.length > limit && (
        <button type="button" className="dk-btn dk-btn-l" style={{ alignSelf: 'center' }} onClick={() => setLimit(n => n + PAGE)}>
          {t('showMoreItems', { count: Math.min(PAGE, found.length - limit) })}
        </button>
      )}

      <Modal isOpen={!!menu} onClose={() => setMenu(null)} title={menu?.title} maxWidth="420px">
        {menu && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {manageable(menu) && canRename && (
              <button type="button" className="dk-btn dk-btn-l" onClick={fromMenu(g => setRenaming({ group: g, title: g.title }))}>
                <PenLine size={17} aria-hidden="true" /> {t('pipeline.renameTitle')}
              </button>
            )}
            {assignable(menu) && (
              <button type="button" className="dk-btn dk-btn-l" onClick={fromMenu(pickClient)}>
                <User size={17} aria-hidden="true" /> {t('pipeline.client')}
              </button>
            )}
            {manageable(menu) && canClose && (
              <button type="button" className="dk-btn dk-btn-l" disabled={saving} onClick={fromMenu(g => setClosed(g, !g.closedByUser))}>
                {menu.closedByUser ? <RotateCcw size={17} aria-hidden="true" /> : <Archive size={17} aria-hidden="true" />}
                {menu.closedByUser ? t('pipeline.reopen') : t('pipeline.close')}
              </button>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!choose} onClose={() => setChoose(null)} title={choose ? t(`pipeline.step.${choose.step.id}`) : ''}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {choose?.docs.map(d => (
            <button key={d.id} type="button" className="dk-btn dk-btn-l" style={{ justifyContent: 'space-between' }} onClick={() => open(choose.step.route, d.id)}>
              <span>{d.title || d.name}</span>
              {choose.step.id === 'quote' && <span>{t(`quoteStatus.${d.status || 'draft'}`)}</span>}
            </button>
          ))}
        </div>
      </Modal>

      <Modal isOpen={!!renaming} onClose={() => !saving && setRenaming(null)} title={t('pipeline.renameTitle')}>
        {renaming && (
          <form onSubmit={saveName} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input autoFocus className="dk-input" maxLength={200} aria-label={t('pipeline.renameTitle')} value={renaming.title} onChange={e => setRenaming(r => ({ ...r, title: e.target.value }))} />
            <span className="dk-m">{t('pipeline.renameNote')}</span>
            <button type="submit" className="dk-btn dk-btn-dark" style={{ alignSelf: 'flex-end' }} disabled={saving || !renaming.title.trim()}>{t('pipeline.save')}</button>
          </form>
        )}
      </Modal>

      {picking && <ProjectClientModal current={picking.group.client} locked={picking.group.clientLocked} saving={saving} onChoose={assignClient} onClose={closePicker} />}

      {followUp && <AftersalesModal client={clients.find(c => c.id === followUp.clientId)} onClose={closeFollowUp} />}

      <AlertModal isOpen={alert.open} onClose={clearAlert} message={alert.message} type={alert.type} />
    </section>
  );
}
