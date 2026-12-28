import { describe, it, expect } from 'vitest';
import { sectionFromSurvey, acceptedItems } from '@/lib/quoteFromSurvey';

describe('an offer made from a survey', () => {
  it('keeps every section size', () => {
    const sizes = { width_m: 4, length_m: 3.5, height_m: 2.7, perimeter_m: 15, window_count: 1, door_count: 0, size_m2: 14 };
    const entry = { id: 'e', name: 'Fürdő', ...sizes };
    expect(sectionFromSurvey(entry, 'q')).toMatchObject({ ...sizes, name: 'Fürdő', quote_id: 'q', survey_entry_id: 'e' });
  });
  it('leaves out suggestions nobody accepted', () => {
    expect(acceptedItems([{ id: 1, is_confirmed: true }, { id: 2, is_confirmed: false }])).toEqual([{ id: 1, is_confirmed: true }]);
  });
});
