import { addableSteps, newDocumentPath } from '@/lib/cardSteps';

const group = (extra) => ({ prechecks: [], surveys: [], quotes: [], projects: [], ...extra });
const one = [{ id: 'x' }];

describe('addableSteps', () => {
  it.each([
    ['pre-check only', { prechecks: one }, ['survey', 'quote', 'project', 'followUp']],
    ['survey only', { surveys: one }, ['quote', 'project', 'followUp']],
    ['pre-check and offer', { prechecks: one, quotes: one }, ['project', 'followUp']],
    ['running project', { quotes: one, projects: one }, ['followUp']],
    ['closed card', { quotes: one, closed: true }, ['followUp']],
    ['locked card', { surveys: one, locked: true }, []],
    ['sample documents', { surveys: [{ is_seed: true }] }, []],
    ['empty card', {}, []],
  ])('%s', (_, extra, expected) => {
    expect(addableSteps(group(extra))).toEqual(expected);
  });
});

describe('newDocumentPath', () => {
  it('carries what the card knows', () => {
    const url = newDocumentPath('quote', { title: 'Bath & WC', jobId: 'j', surveyId: 's', quoteId: 'q' });
    expect(url).toBe('/ajanlatok/uj?from=card&title=Bath+%26+WC&ws=personal&job=j&survey=s');
  });
});
