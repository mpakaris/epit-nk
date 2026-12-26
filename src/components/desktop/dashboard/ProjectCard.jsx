'use client';

import { useTranslations } from 'next-intl';
import { Check, Lock, MoreVertical, Plus } from 'lucide-react';
import { addableSteps, stepStatuses } from '@/lib/cardSteps';

export const STEPS = [
  { id: 'precheck', list: 'prechecks', route: 'elozetesek' },
  { id: 'survey',   list: 'surveys',  route: 'felmeres' },
  { id: 'quote',    list: 'quotes',   route: 'ajanlatok' },
  { id: 'project',  list: 'projects', route: 'projektek' },
  { id: 'followUp' },
];

// One project: its name and the five steps of its life cycle
export default function ProjectCard({ group, canAdd, onStep, onAdd, onMenu }) {
  const t = useTranslations('mobilePods');
  const statuses = stepStatuses(group);
  const addable = addableSteps(group);

  return (
    <article className="dk-pc">
      <div className="dk-pc-top">
        <div className="dk-pc-name">
          <b>{group.locked && <Lock size={13} role="img" aria-label={t('locked')} />} {group.title}</b>
          <span className="dk-m">{[group.clientName, group.closed && t('pipeline.badge.closed')].filter(Boolean).join(' · ')}</span>
        </div>
        {onMenu && (
          <button type="button" className="dk-pc-menu" onClick={onMenu} aria-haspopup="dialog" aria-label={`${t('pipeline.cardMenu')}: ${group.title}`}>
            <MoreVertical size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="dk-pc-steps">
        {STEPS.map(step => {
          const docs = step.list ? group[step.list] : [];
          const present = docs.length > 0;
          const addHere = !present && canAdd && addable.includes(step.id);
          const label = t(`pipeline.step.${step.id}`);
          const status = statuses[step.id];
          const look = [`dk-pc-step dk-pc-${step.id}`, (present || addHere) && 'dk-on', step.list && 'dk-typed'].filter(Boolean).join(' ');
          return (
            <button
              key={step.id} type="button" className={look}
              disabled={!addHere && !(present && step.route)}
              onClick={() => (present ? onStep(step, docs) : onAdd(step.id))}
              aria-label={`${label}: ${present ? docs.length : addHere ? t('pipeline.add.chip') : t('pipeline.missing')}`}
            >
              <span className="dk-pc-label">{label}{docs.length > 1 ? ` ×${docs.length}` : ''}</span>
              <span className="dk-pc-dash" aria-hidden="true" />
              <span className="dk-pc-dot" aria-hidden="true">
                {present ? <Check size={20} strokeWidth={3.2} /> : addHere ? <Plus size={20} strokeWidth={3.2} /> : null}
              </span>
              <span className="dk-pc-status">{status ? t(`pipeline.stepStatus.${status}`) : ''}</span>
            </button>
          );
        })}
      </div>
    </article>
  );
}
