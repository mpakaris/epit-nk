'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import { formatMoney } from '@/lib/constants';
import { addableSteps, stepStatuses } from '@/lib/cardSteps';

// Colours of the status under each step: background, text
const STATUS_LOOK = {
  waiting:  ['var(--m-neutral-bg)', 'var(--m-neutral-text)'],
  answered: ['var(--m-precheck-tint)', 'var(--m-precheck-ink)'],
  open:     ['var(--m-survey-tint)', 'var(--m-survey-ink)'],
  done:     ['var(--m-ok-bg)', 'var(--m-ok)'],
  inactive: ['var(--m-neutral-bg)', 'var(--m-neutral-text)'],
  draft:    ['var(--m-warn-bg)', 'var(--m-warn)'],
  sent:     ['var(--m-offer-tint)', 'var(--m-offer-ink)'],
  accepted: ['var(--m-ok-bg)', 'var(--m-ok)'],
  rejected: ['var(--m-danger-bg)', 'var(--m-danger)'],
  active:   ['var(--m-ok-bg)', 'var(--m-ok)'],
  paused:   ['var(--m-warn-bg)', 'var(--m-warn)'],
  closed:   ['var(--m-neutral-bg)', 'var(--m-neutral-text)'],
};

// Follow-up has no documents yet: its "+" only says that it is coming.
const STEPS = [
  { id: 'precheck', list: 'prechecks', route: 'elozetesek', color: 'var(--m-precheck)' },
  { id: 'survey',   list: 'surveys',  route: 'felmeres',  color: 'var(--m-survey)' },
  { id: 'quote',    list: 'quotes',   route: 'ajanlatok', color: 'var(--m-offer)' },
  { id: 'project',  list: 'projects', route: 'projektek', color: 'var(--m-project)' },
  { id: 'followUp' },
];

const stepOf = (group, doc) => STEPS.find(s => s.list && group[s.list].includes(doc));

export default function ProjectCard({ group, address, docs, found, totals, userCurrency, expanded, onToggle, onOpenDoc, onAdd, onMenu }) {
  const t = useTranslations('mobilePods');
  const [choose, setChoose] = useState(null); // step with several documents
  const statuses = stepStatuses(group);
  const addable = addableSteps(group);

  const tapStep = (step, docs) => {
    if (docs.length === 1) onOpenDoc(step.route, docs[0].id);
    else setChoose(step);
  };

  return (
    <article style={{
      flexShrink: 0, borderRadius: 22, background: 'var(--m-card)', color: 'var(--m-ink)',
      padding: '8px 10px 10px', display: 'flex', flexDirection: 'column', gap: 4,
      boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
      <button type="button" onClick={onToggle} aria-expanded={expanded} style={{ flex: 1, minWidth: 0, minHeight: 44, border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '0 4px' }}>
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 16, fontWeight: 700, overflowWrap: 'anywhere' }}>
            {group.locked && <span role="img" aria-label={t('locked')} style={{ marginRight: 4, color: 'var(--m-warn)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
            </span>}
            {group.title}
          </span>
          {(group.clientName || address) && <span style={{ fontSize: 13, color: 'var(--m-ink-2)' }}>{[group.clientName, address].filter(Boolean).join(' · ')}</span>}
        </span>
      </button>
      {onMenu && (
        <button type="button" onClick={onMenu} aria-haspopup="dialog" aria-label={`${t('pipeline.cardMenu')}: ${group.title}`} style={{ flexShrink: 0, width: 44, height: 44, border: 0, background: 'transparent', color: 'var(--m-ink-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
        </button>
      )}
      </div>

      <div style={{ display: 'flex', gap: 3, margin: '0 -2px', padding: '2px 0' }}>
        {STEPS.map(step => {
          const docs = step.list ? group[step.list] : [];
          const present = docs.length > 0;
          const canAdd = !present && !!onAdd && addable.includes(step.id);
          const label = t(`pipeline.step.${step.id}`);
          // Filled: the document exists. White and raised with "+": it can be created. Flat: nothing to do.
          const look = present ? { background: step.color, color: '#fff' }
            : canAdd ? { background: 'var(--m-card)', color: 'var(--m-ink)', boxShadow: '0 2px 10px rgba(0,0,0,0.16)' }
            : { background: 'var(--m-line)', color: 'var(--m-ink-2)' };
          const status = statuses[step.id];
          return (
            <div key={step.id} style={{ flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <button
              type="button"
              disabled={!present && !canAdd}
              onClick={() => (present ? tapStep(step, docs) : onAdd(step.id))}
              aria-label={`${label}: ${present ? docs.length : canAdd ? t('pipeline.add.chip') : t('pipeline.missing')}`}
              style={{ ...look, width: '100%', minHeight: 52, border: 0, borderRadius: 14, padding: '0 1px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, cursor: present || canAdd ? 'pointer' : 'default' }}
            >
              <span style={{ height: 16, display: 'flex', alignItems: 'center' }}>
                {(present || canAdd) && (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={present ? 'M5 12l5 5 9-10' : 'M12 5v14M5 12h14'} />
                  </svg>
                )}
              </span>
              <span style={{ maxWidth: '100%', fontSize: 9.5, letterSpacing: '-0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: present || canAdd ? 700 : 500 }}>
                {label}{docs.length > 1 ? ` ×${docs.length}` : ''}
              </span>
            </button>
            {status && (
              <span style={{ borderRadius: 8, padding: '3px 0', background: STATUS_LOOK[status]?.[0], color: STATUS_LOOK[status]?.[1], fontSize: 9.5, fontWeight: 700, letterSpacing: '-0.03em', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {t(`pipeline.stepStatus.${status}`)}
              </span>
            )}
            </div>
          );
        })}
      </div>

      {docs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 6 }}>
          {docs.map(d => {
            const step = stepOf(group, d);
            const detail = step.id === 'quote'
              ? [d.offer_number, t(`quoteStatus.${d.status || 'draft'}`), found[d.id]?.item && t('pipeline.item', { item: found[d.id].item })]
              : step.id === 'precheck'
                ? [d.title, t(`pipeline.precheckStatus.${d.status === 'submitted' ? 'submitted' : 'pending'}`)]
                : [d.title || d.name];
            return (
              <button key={d.id} type="button" onClick={() => onOpenDoc(step.route, d.id)} style={{ width: '100%', minHeight: 56, border: 0, borderRadius: 16, background: 'var(--m-sheet)', color: 'var(--m-ink)', textAlign: 'left', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{t(`pipeline.step.${step.id}`)}</span>
                  <span style={{ fontSize: 12.5, color: 'var(--m-neutral-text)', overflowWrap: 'anywhere' }}>{detail.filter(Boolean).join(' · ')}</span>
                </span>
                {totals[d.id] > 0 && <span style={{ flexShrink: 0, fontSize: 13, fontWeight: 700 }}>{formatMoney(totals[d.id], userCurrency)}</span>}
              </button>
            );
          })}
        </div>
      )}

      {choose && (
        <Sheet onClose={() => setChoose(null)} title={t(`pipeline.step.${choose.id}`)} ariaLabel={t(`pipeline.step.${choose.id}`)}>
          {group[choose.list].map(d => (
            <button
              key={d.id}
              type="button"
              onClick={() => { setChoose(null); onOpenDoc(choose.route, d.id); }}
              style={{ width: '100%', minHeight: 60, border: 0, borderRadius: 20, background: 'var(--m-card)', color: 'var(--m-ink)', padding: '8px 16px', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
            >
              <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{d.title || d.name}</span>
              {choose.id === 'quote' && <span style={{ flexShrink: 0, fontSize: 13, color: 'var(--m-ink-2)' }}>{t(`quoteStatus.${d.status || 'draft'}`)}</span>}
            </button>
          ))}
        </Sheet>
      )}
    </article>
  );
}
