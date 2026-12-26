'use client';

import { useState } from 'react';
import { SwipeToDismiss } from '@/components/mobile/SwipeToDismiss';
import { MAX_STEPS } from '@/lib/itemSteps';

const ROW = { display: 'flex', alignItems: 'center', gap: 6, background: '#F1F1F3', borderRadius: 16, padding: '2px 4px 2px 14px' };
const INPUT = { flex: 1, minWidth: 0, height: 44, border: 0, background: 'transparent', fontSize: 16, color: '#0E1116', outline: 'none' };

/**
 * The sub-items of one item: rename in place, swipe or tap × to delete, add at the end.
 * `askDelete` comes from the sheet's useConfirmDelete: the dialog must render outside the Sheet.
 */
export function StepsField({ steps, onChange, labels, askDelete }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...steps, text]);
    setDraft('');
  };
  const remove = i => askDelete(() => onChange(steps.filter((_, j) => j !== i)), { name: steps[i] });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#0E1116' }}>{labels.title}</span>
      {steps.map((step, i) => (
        <SwipeToDismiss key={i} onDismiss={() => remove(i)}>
          <div style={ROW}>
            <input value={step} maxLength={80} aria-label={labels.title} style={INPUT}
              onChange={e => onChange(steps.map((s, j) => (j === i ? e.target.value : s)))} />
            <button type="button" onClick={() => remove(i)} aria-label={labels.remove}
              style={{ width: 44, height: 44, flexShrink: 0, border: 0, background: 'transparent', color: '#8A8F97', fontSize: 20, cursor: 'pointer' }}>×</button>
          </div>
        </SwipeToDismiss>
      ))}
      {steps.length < MAX_STEPS && (
        <div style={{ ...ROW, background: '#fff', border: '1px dashed #C0BDB8' }}>
          <input value={draft} maxLength={80} placeholder={labels.add} aria-label={labels.add} style={INPUT}
            onChange={e => setDraft(e.target.value)} onBlur={add}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" onClick={add} aria-label={labels.add}
            style={{ width: 44, height: 44, flexShrink: 0, border: 0, background: 'transparent', color: '#0E1116', fontSize: 22, cursor: 'pointer' }}>+</button>
        </div>
      )}
    </div>
  );
}
