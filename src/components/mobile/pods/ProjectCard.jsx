'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Sheet from '@/components/mobile/Sheet';
import { formatMoney } from '@/lib/constants';

const BADGE = {
  closed:   ['var(--m-neutral-bg)', 'var(--m-neutral-text)'],
  active:   ['var(--m-ok-bg)', 'var(--m-ok)'],
  paused:   ['var(--m-warn-bg)', 'var(--m-warn)'],
  accepted: ['var(--m-ok-bg)', 'var(--m-ok)'],
  sent:     ['var(--m-offer-tint)', 'var(--m-offer-ink)'],
  draft:    ['var(--m-warn-bg)', 'var(--m-warn)'],
  rejected: ['var(--m-danger-bg)', 'var(--m-danger)'],
  survey:   ['var(--m-survey-tint)', 'var(--m-survey-ink)'],
};

// Pre-check and follow-up have no linked documents yet, so those steps stay empty.
const STEPS = [
  { id: 'precheck' },
  { id: 'survey',   list: 'surveys',  route: 'felmeres',  color: 'var(--m-survey)' },
  { id: 'quote',    list: 'quotes',   route: 'ajanlatok', color: 'var(--m-offer)' },
  { id: 'project',  list: 'projects', route: 'projektek', color: 'var(--m-project)' },
  { id: 'followUp' },
];

const stepOf = (group, doc) => STEPS.find(s => s.list && group[s.list].includes(doc));

export default function ProjectCard({ group, address, docs, found, totals, userCurrency, expanded, onToggle, onOpenDoc }) {
  const t = useTranslations('mobilePods');
  const [choose, setChoose] = useState(null); // step with several documents
  const [badgeBg, badgeFg] = BADGE[group.badge];

  const tapStep = (step, docs) => {
    if (docs.length === 1) onOpenDoc(step.route, docs[0].id);
    else setChoose(step);
  };

  return (
    <article style={{
      flexShrink: 0, borderRadius: 22, background: 'var(--m-card)', color: 'var(--m-ink)',
      padding: '14px 10px 6px', display: 'flex', flexDirection: 'column', gap: 4,
      boxShadow: 'inset 0 1px 0 #fff, 0 16px 26px -14px rgba(0,0,0,0.7), 0 3px 6px -2px rgba(0,0,0,0.3)',
    }}>
      <button type="button" onClick={onToggle} aria-expanded={expanded} style={{ width: '100%', minHeight: 44, border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, padding: '0 4px' }}>
        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <span style={{ fontSize: 16, fontWeight: 700, overflowWrap: 'anywhere' }}>
            {group.locked && <span role="img" aria-label={t('locked')} style={{ marginRight: 4, color: 'var(--m-warn)' }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>
            </span>}
            {group.title}
          </span>
          {(group.clientName || address) && <span style={{ fontSize: 13, color: 'var(--m-ink-2)' }}>{[group.clientName, address].filter(Boolean).join(' · ')}</span>}
        </span>
        <span style={{ flexShrink: 0, padding: '4px 10px', borderRadius: 12, background: badgeBg, color: badgeFg, fontSize: 12, fontWeight: 700 }}>
          {t(`pipeline.badge.${group.badge}`)}
        </span>
      </button>

      <div style={{ display: 'flex', gap: 3 }}>
        {STEPS.map(step => {
          const docs = step.list ? group[step.list] : [];
          const present = docs.length > 0;
          const label = t(`pipeline.step.${step.id}`);
          return (
            <button
              key={step.id}
              type="button"
              disabled={!present}
              onClick={() => tapStep(step, docs)}
              aria-label={`${label}: ${present ? docs.length : t('pipeline.missing')}`}
              style={{ flex: '1 1 auto', minWidth: 0, minHeight: 52, border: 0, background: 'transparent', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', gap: 4, cursor: present ? 'pointer' : 'default' }}
            >
              <span style={{ height: 16, borderRadius: 8, background: present ? step.color : 'var(--m-line)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {present && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>}
              </span>
              <span style={{ fontSize: 10.5, textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: present ? 700 : 500, color: present ? 'var(--m-ink)' : 'var(--m-ink-2)' }}>
                {label}{docs.length > 1 ? ` ×${docs.length}` : ''}
              </span>
            </button>
          );
        })}
      </div>

      {docs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 6 }}>
          {docs.map(d => {
            const step = stepOf(group, d);
            const detail = step.id === 'quote'
              ? [d.offer_number, t(`quoteStatus.${d.status || 'draft'}`), found[d.id]?.item && t('pipeline.item', { item: found[d.id].item })]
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
