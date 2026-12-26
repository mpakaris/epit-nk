'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Plus, X } from 'lucide-react';
import { MAX_STEPS } from '@/lib/itemSteps';

/**
 * The sub-items of one item in a desktop dialog. `askDelete` comes from useConfirmDelete,
 * whose dialog the caller renders outside its own Modal.
 */
export default function StepsField({ steps, onChange, askDelete }) {
  const t = useTranslations('surveyDetail');
  const [draft, setDraft] = useState('');

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...steps, text]);
    setDraft('');
  };
  const onEnter = fn => e => { if (e.key === 'Enter') { e.preventDefault(); fn(); } };
  const iconBtn = { flexShrink: 0, width: 36, height: 36, border: 0, borderRadius: 18, background: '#F1F1F3', color: '#5A5F68', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: '1rem' }}>
      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.07em', textTransform: 'uppercase', color: '#5A6070' }}>{t('itemsStepsTitle')}</span>
      {steps.map((step, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input className="dk-input" value={step} maxLength={80} aria-label={t('itemsStepsTitle')} onKeyDown={onEnter(() => {})}
            onChange={e => onChange(steps.map((s, j) => (j === i ? e.target.value : s)))} />
          <button type="button" style={iconBtn} aria-label={t('itemsDeleteBtn')}
            onClick={() => askDelete(() => onChange(steps.filter((_, j) => j !== i)), { name: step })}><X size={14} aria-hidden="true" /></button>
        </div>
      ))}
      {steps.length < MAX_STEPS && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <input className="dk-input" value={draft} maxLength={80} placeholder={t('itemsStepsAdd')} aria-label={t('itemsStepsAdd')}
            onChange={e => setDraft(e.target.value)} onBlur={add} onKeyDown={onEnter(add)} />
          <button type="button" style={iconBtn} aria-label={t('itemsStepsAdd')} onClick={add}><Plus size={14} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  );
}
