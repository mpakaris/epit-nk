'use client';

import { noteAndSteps } from '@/lib/itemSteps';

/** What sits under an item's name in a desktop table row: its note and its sub-items. */
export default function ItemExtras({ item }) {
  const { note, steps } = noteAndSteps(item);
  return (
    <>
      {note && <span style={{ display: 'block', fontSize: 12, color: '#8A8F98', fontWeight: 500, marginTop: 2 }}>{note}</span>}
      {steps.length > 0 && (
        <ul style={{ margin: '4px 0 0', paddingLeft: 16, listStyle: 'disc', fontSize: 12.5, color: '#5A5F68', fontWeight: 500, lineHeight: 1.55 }}>
          {steps.map((step, i) => <li key={i}>{step}</li>)}
        </ul>
      )}
    </>
  );
}
