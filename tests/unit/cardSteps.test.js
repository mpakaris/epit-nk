import { addableSteps, newDocumentPath, stepStatuses } from '@/lib/cardSteps';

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

describe('stepStatuses', () => {
  it('gives each existing step its own status', () => {
    const statuses = stepStatuses(group({ prechecks: [{ status: 'submitted' }], surveys: [{ status: 'done' }], quotes: [{ status: 'sent' }], projects: [{ status: 'active', closed_at: 'x' }] }));
    expect(statuses).toEqual({ precheck: 'answered', survey: 'done', quote: 'sent', project: 'closed' });
  });

  it('leaves missing steps without one', () => {
    expect(stepStatuses(group({ surveys: [{ status: 'active' }] }))).toEqual({ precheck: undefined, survey: 'open', quote: undefined, project: undefined });
  });
});
