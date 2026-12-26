'use client';

import { noteAndSteps } from '@/lib/itemSteps';

/** What sits under an item's name: its note and its sub-items. */
export function ItemExtras({ note: rawNote, steps: rawSteps }) {
  const { note, steps } = noteAndSteps({ notes: rawNote, steps: rawSteps });
  return (
    <>
      {note && <div style={{ fontSize: 12, color: '#5A5F68', fontStyle: 'italic', marginTop: 2, overflowWrap: 'anywhere' }}>{note}</div>}
      {steps.length > 0 && (
        <ul style={{ margin: '6px 0 0', paddingLeft: 16, listStyle: 'disc', fontSize: 12.5, fontWeight: 500, color: '#5A5F68', lineHeight: 1.6 }}>
          {steps.map((step, i) => <li key={i}>{step}</li>)}
        </ul>
      )}
    </>
  );
}
