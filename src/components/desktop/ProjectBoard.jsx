'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Archive, Check, FolderKanban, Lock, PenLine, Plus, RotateCcw, User } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import Modal, { AlertModal } from '@/components/Modal';
import AftersalesModal from '@/components/desktop/AftersalesModal';
import ProjectClientModal from '@/components/desktop/ProjectClientModal';
import useProjectCardActions from '@/hooks/useProjectCardActions';
import { buildProjectGroups } from '@/lib/projectGroups';
import { addableSteps, stepStatuses } from '@/lib/cardSteps';
import { searchProjects, quoteTotals, quoteItems, isFiltering, EMPTY_FILTER } from '@/lib/projectSearch';
import { formatMoney } from '@/lib/constants';
import { LIMIT } from '@/lib/textLimits';

const PAGE = 5;

// Pre-checks have no desktop page yet, so their step cannot be opened here
const STEPS = [
  { id: 'precheck', list: 'prechecks' },
  { id: 'survey',   list: 'surveys',  route: 'felmeres' },
  { id: 'quote',    list: 'quotes',   route: 'ajanlatok' },
  { id: 'project',  list: 'projects', route: 'projektek' },
  { id: 'followUp' },
];

const FILTERS = [
  { type: 'all' }, { type: 'precheck' }, { type: 'survey' }, { type: 'quote' },
  ...['draft', 'sent', 'accepted', 'rejected'].map(status => ({ type: 'quote', status })),
  { type: 'project' }, { type: 'closed' },
];

// Project cards of the active workspace (desktop)
export default function ProjectBoard() {
  const t = useTranslations('mobilePods');
  const router = useRouter();
  const {
    surveys = [], quotes = [], projects = [], clients = [], collectives = [], quoteEntries = [], quoteSections = [],
    activeCollectiveId, isDemoMode, impersonating, dataReady, userCurrency, refreshSupabaseData,
    jobs: demoJobs,
  } = useApp();

  const [preChecks, setPreChecks] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [query, setQuery] = useState('');
  const [filterIndex, setFilterIndex] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [choose, setChoose] = useState(null);     // { step, docs }
  const [renaming, setRenaming] = useState(null); // { group, title }

  // Pre-checks and jobs are not in the context. Both routes answer for the signed-in user,
  // so while impersonating they would show the superadmin's own data: skip them.
  const loadCardData = useCallback(() => {
    if (isDemoMode || impersonating) return;
    fetch('/api/pre-checks?all=1').then(r => (r.ok ? r.json() : null)).then(d => d && setPreChecks(d.pre_checks || [])).catch(() => {});
    fetch('/api/jobs').then(r => (r.ok ? r.json() : null)).then(d => d && setJobs(d.jobs || [])).catch(() => {});
  }, [isDemoMode, impersonating]);

  useEffect(() => { if (dataReady !== false) loadCardData(); }, [dataReady, loadCardData]);

  const col = collectives.find(c => c.collective_id === activeCollectiveId);
  const ws = col
    ? { id: col.collective_id, isPersonal: false, role: col.role, status: col.status, canCreate: col.role === 'owner' }
    : { id: 'personal', isPersonal: true, canCreate: true };
  const inWs = (d) => (col ? d.collective_id === col.collective_id : !d.collective_id);

  const { canChange, canRename, canClose, canAssign, add, rename, setClosed, saving, alert, clearAlert, followUp, closeFollowUp, picking, assignClient, pickClient, closePicker } =
    useProjectCardActions(ws, () => { loadCardData(); refreshSupabaseData?.(); });

  const wsQuotes = quotes.filter(inWs);
  const groups = buildProjectGroups({
    surveys: surveys.filter(inWs), quotes: wsQuotes, projects: projects.filter(inWs),
    preChecks: preChecks.filter(inWs), clients, jobs: demoJobs || jobs,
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

  const saveName = async (e) => {
    e.preventDefault();
    if (await rename(renaming.group, renaming.title)) setRenaming(null);
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-label={t('pipeline.boardTitle')}>
      <div className="dk-pj-head">
        <h2 className="dk-pj-title"><FolderKanban size={20} aria-hidden="true" /> {t('pipeline.boardTitle')}</h2>
        <input maxLength={LIMIT.search}
          type="search" className="dk-input dk-pj-search" value={query}
          onChange={e => { setQuery(e.target.value); setLimit(PAGE); }}
          placeholder={t('pipeline.search')} aria-label={t('pipeline.search')}
        />
        <select
          className="dk-input dk-pj-filter" value={filterIndex} aria-label={t('pipeline.filter')}
          onChange={e => { setFilterIndex(Number(e.target.value)); setLimit(PAGE); }}
        >
          {FILTERS.map((f, i) => <option key={i} value={i}>{filterLabel(f)}</option>)}
        </select>
      </div>

      {found.slice(0, limit).map(({ group }) => {
        const statuses = stepStatuses(group);
        const addable = addableSteps(group);
        const manageable = (group.jobId || isDemoMode) && !group.locked;
        return (
          <article key={group.key} className="dk-card dk-pj-card">
            <div className="dk-pj-name">
              <b>
                {group.locked && <Lock size={13} role="img" aria-label={t('locked')} />} {group.title}
              </b>
              <span className="dk-m">{[group.clientName, group.closed && t('pipeline.badge.closed')].filter(Boolean).join(' · ')}</span>
            </div>

            <div className="dk-pj-steps">
              {STEPS.map(step => {
                const docs = step.list ? group[step.list] : [];
                const present = docs.length > 0;
                const canAdd = !present && canChange && addable.includes(step.id);
                const status = statuses[step.id];
                const total = step.id === 'quote' && docs[0] ? totals[docs[0].id] : 0;
                const label = t(`pipeline.step.${step.id}`);
                const enabled = canAdd || (present && !!step.route);
                return (
                  <button
                    key={step.id} type="button" disabled={!enabled}
                    className={`dk-pj-step ${present ? `dk-pj-${step.id}` : canAdd ? 'dk-pj-add' : 'dk-pj-none'}`}
                    onClick={() => (present ? tapStep(step, docs) : add(group, step.id))}
                    aria-label={`${label}: ${present ? docs.length : canAdd ? t('pipeline.add.chip') : t('pipeline.missing')}`}
                  >
                    <span className="dk-pj-step-label">
                      {present ? <Check size={14} aria-hidden="true" /> : canAdd ? <Plus size={14} aria-hidden="true" /> : null}
                      {label}{docs.length > 1 ? ` ×${docs.length}` : ''}
                    </span>
                    {status && <span className="dk-pj-step-status">{[t(`pipeline.stepStatus.${status}`), total > 0 && formatMoney(total, userCurrency)].filter(Boolean).join(' · ')}</span>}
                  </button>
                );
              })}
            </div>

            <div className="dk-pj-actions">
              {manageable && canRename && (
                <button type="button" className="dk-pj-icon" title={t('pipeline.renameTitle')} aria-label={`${t('pipeline.renameTitle')}: ${group.title}`} onClick={() => setRenaming({ group, title: group.title })}>
                  <PenLine size={17} aria-hidden="true" />
                </button>
              )}
              {canAssign && !group.locked && (group.clientJobIds.length > 0 || isDemoMode) && (
                <button type="button" className="dk-pj-icon" title={t('pipeline.client')} aria-label={`${t('pipeline.client')}: ${group.title}`} onClick={() => pickClient(group)}>
                  <User size={17} aria-hidden="true" />
                </button>
              )}
              {manageable && canClose && (group.closedByUser ? (
                <button type="button" className="dk-pj-icon" disabled={saving} title={t('pipeline.reopen')} aria-label={`${t('pipeline.reopen')}: ${group.title}`} onClick={() => setClosed(group, false)}>
                  <RotateCcw size={17} aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="dk-pj-icon" disabled={saving} title={t('pipeline.close')} aria-label={`${t('pipeline.close')}: ${group.title}`} onClick={() => setClosed(group, true)}>
                  <Archive size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
          </article>
        );
      })}

      {found.length === 0 && (
        <div className="dk-card dk-pj-empty dk-m">{isFiltering(query, filter) ? t('pipeline.noResults') : t('pipeline.empty')}</div>
      )}
      {found.length > limit && (
        <button type="button" className="dk-btn dk-btn-l" style={{ alignSelf: 'center' }} onClick={() => setLimit(n => n + PAGE)}>
          {t('showMoreItems', { count: Math.min(PAGE, found.length - limit) })}
        </button>
      )}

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
