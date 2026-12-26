/**
 * The sub-items of a work item (column `steps`). A group is one item with one price and
 * a list of steps; the steps have no quantity or price of their own.
 */
export const MAX_STEPS = 20;
const MAX_LENGTH = 80;

export function cleanSteps(steps) {
  return (Array.isArray(steps) ? steps : [])
    .map(s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_STEPS);
}

/** For inserts: the column is only named when there is something to store. */
export function stepsColumn(steps) {
  const list = cleanSteps(steps);
  return list.length ? { steps: list } : {};
}

/**
 * Note and sub-items of a stored item. Before migration 228 the first trial kept the
 * sub-items as "· " lines in the note; the migration moves them to `steps`.
 */
export function noteAndSteps(item) {
  const lines = (item?.notes || '').split('\n');
  const inNote = lines.filter(l => l.startsWith('· ')).map(l => l.slice(2));
  const legacy = !item?.steps?.length && inNote.length > 0;
  return {
    note: lines.filter(l => !l.startsWith('· ')).join('\n'),
    steps: legacy ? inNote : item?.steps || [],
    legacy,
  };
}
