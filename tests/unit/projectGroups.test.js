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
