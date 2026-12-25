import { buildProjectGroups } from '@/lib/projectGroups';

const at = (day) => `2026-01-${String(day).padStart(2, '0')}T10:00:00Z`;
const doc = (id, extra = {}) => ({ id, title: id, created_at: at(1), ...extra });
const badgeOf = (input) => buildProjectGroups(input)[0].badge;

describe('buildProjectGroups', () => {
  it('joins survey, quote and project into one card', () => {
    const groups = buildProjectGroups({
      surveys: [doc('s1')],
      quotes: [doc('q1', { survey_id: 's1', project_id: 'p1', status: 'accepted' })],
      projects: [doc('p1', { name: 'P', status: 'active' })],
    });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 'p:p1', badge: 'active' });
    expect(groups[0].surveys).toHaveLength(1);
  });

  it.each([
    ['closed', { projects: [doc('p', { status: 'closed' })] }],
    ['active', { projects: [doc('p', { status: 'active' })] }],
    ['paused', { projects: [doc('p', { status: 'paused' })] }],
    ['accepted', { quotes: [doc('q', { status: 'accepted' })] }],
    ['sent', { quotes: [doc('q', { status: 'sent' })] }],
    ['draft', { quotes: [doc('q', { status: 'draft' })] }],
    ['rejected', { quotes: [doc('q', { status: 'rejected' })] }],
    ['survey', { surveys: [doc('s')] }],
  ])('badge %s', (badge, input) => {
    expect(badgeOf(input)).toBe(badge);
  });

  it('keeps quotes for different clients apart and shows the shared survey on both', () => {
    const groups = buildProjectGroups({
      surveys: [doc('s')],
      quotes: [doc('q1', { survey_id: 's', client_id: 'a' }), doc('q2', { survey_id: 's', client_id: 'b' })],
    });
    expect(groups).toHaveLength(2);
    expect(groups.every(g => g.surveys.length === 1)).toBe(true);
  });

  it('hides a photo-only survey', () => {
    const groups = buildProjectGroups({
      surveys: [doc('s', { title: 'Bath', created_at: at(3) })],
      quotes: [doc('q', { title: 'Bath', survey_id: 's' })],
    });
    expect(groups).toHaveLength(1);
    expect(groups[0].surveys).toHaveLength(0);
  });

  it('puts unlinked sample documents on one card', () => {
    const seed = { is_seed: true };
    expect(buildProjectGroups({
      surveys: [doc('s', seed)], quotes: [doc('q', seed)], projects: [doc('p', seed)],
    })).toHaveLength(1);
  });

  it('tolerates links to documents that are not loaded', () => {
    const [group] = buildProjectGroups({ quotes: [doc('q', { survey_id: 'gone', project_id: 'gone' })] });
    expect(group.surveys).toHaveLength(0);
    expect(group.projects).toHaveLength(0);
  });

  it('orders by latest activity and skips deleted documents', () => {
    const groups = buildProjectGroups({
      quotes: [doc('old'), doc('new', { updated_at: at(9) }), doc('gone', { deleted_at: at(2) })],
    });
    expect(groups.map(g => g.title)).toEqual(['new', 'old']);
  });
});

describe('pre-checks', () => {
  const pc = (extra) => doc('c', { status: 'pending', contact_name: 'Kiss János', ...extra });

  it('get a card of their own, with the contact as client', () => {
    const groups = buildProjectGroups({ preChecks: [pc()], quotes: [doc('q')] });
    expect(groups).toHaveLength(2);
    expect(groups.find(g => g.prechecks.length)).toMatchObject({ key: 'c:c', clientName: 'Kiss János', badge: 'precheck' });
  });

  it('move to the top and change badge when answered', () => {
    const [first] = buildProjectGroups({ preChecks: [pc({ status: 'submitted', submitted_at: at(9) })], quotes: [doc('q', { updated_at: at(5) })] });
    expect(first.badge).toBe('answered');
  });
});

describe('documents created from a pre-check', () => {
  const preChecks = [doc('c', { status: 'submitted' })];
  const from = { pre_check_id: 'c' };

  it('stay on its card, and their badge wins', () => {
    const groups = buildProjectGroups({
      preChecks,
      surveys: [doc('s', from)],
      quotes: [doc('q', { ...from, survey_id: 's', status: 'draft' })],
    });
    expect(groups).toHaveLength(1);
    expect(groups[0].badge).toBe('draft');
    expect(groups[0].prechecks).toHaveLength(1);
  });

  it('join an offer and a project that share it', () => {
    expect(buildProjectGroups({ preChecks, quotes: [doc('q', from)], projects: [doc('p', from)] })).toHaveLength(1);
  });

  it('keep a survey and an offer from the same pre-check together', () => {
    expect(buildProjectGroups({ preChecks, surveys: [doc('s', from)], quotes: [doc('q', from)] })).toHaveLength(1);
  });

  it('survive a pre-check that is gone', () => {
    expect(buildProjectGroups({ quotes: [doc('q', from)] })).toHaveLength(1);
  });

  it('keep an offer made later from the survey on the same card', () => {
    expect(buildProjectGroups({ preChecks, surveys: [doc('s', from)], quotes: [doc('q', { survey_id: 's' })] })).toHaveLength(1);
  });
});

describe('jobs', () => {
  it('group all document types by job_id, even without other links', () => {
    const job = { job_id: 'j' };
    const groups = buildProjectGroups({ preChecks: [doc('c', job)], surveys: [doc('s', job)], quotes: [doc('q', job)], projects: [doc('p', job)] });
    expect(groups).toHaveLength(1);
    expect(groups[0].jobId).toBe('j');
  });

  it('keep different jobs apart even when a survey is shared', () => {
    const groups = buildProjectGroups({ surveys: [doc('s', { job_id: 'a' })], quotes: [doc('q', { job_id: 'b', survey_id: 's' })] });
    expect(groups).toHaveLength(2);
  });

  it('show the name the card was renamed to', () => {
    const groups = buildProjectGroups({ surveys: [doc('s', { job_id: 'j', title: 'old' })], jobs: [{ id: 'j', title: 'Kitchen' }] });
    expect(groups[0].title).toBe('Kitchen');
  });
});
