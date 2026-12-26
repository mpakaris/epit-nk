'use client';

import { useState } from 'react';
import { cleanSteps, noteAndSteps } from '@/lib/itemSteps';

/** Sub-item state for an item sheet. `fields` names `steps` only when they changed. */
export function useItemSteps(initial) {
  const [stored] = useState(() => noteAndSteps(initial));
  const [steps, setSteps] = useState(stored.steps);
  const list = cleanSteps(steps);
  const changed = JSON.stringify(list) !== JSON.stringify(stored.steps);
  // A legacy item moves its sub-items out of the note when saved.
  return { steps, setSteps, changed, note: stored.note, fields: changed || stored.legacy ? { steps: list } : {} };
}
