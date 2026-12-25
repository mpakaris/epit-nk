import { describe, it, expect } from 'vitest';
import { surveyLink } from '@/lib/jobs';
import { checkSurveyAccess } from '@/lib/surveyAccess';
import { preCheckText } from '@/lib/preCheckPrefill';
import { buildProjectGroups } from '@/lib/projectGroups';

// Just enough of the Supabase builder for these lookups
function fakeAdmin(tables) {
  return {
    from(name) {
      let rows = tables[name] || [];
      const q = {
        select: () => q,
        eq: (k, v) => { rows = rows.filter(r => r[k] === v); return q; },
        in: (k, v) => { rows = rows.filter(r => v.includes(r[k])); return q; },
        is: (k, v) => { rows = rows.filter(r => (r[k] ?? null) === v); return q; },
        not: (k) => { rows = rows.filter(r => r[k] != null); return q; },
        maybeSingle: async () => ({ data: rows[0] || null }),
        then: (resolve) => resolve({ data: rows }),
      };
      return q;
    },
  };
}

const personal = { id: 's1', owner_id: 'victim', created_by: 'victim', collective_id: null };
const member = (user_id, role, collective_id = 'c1') => ({ user_id, role, collective_id, status: 'active' });
const quote = (owner, extra) => ({ survey_id: 's1', collective_id: 'c1', owner_id: owner, created_by: owner, ...extra });

describe('survey access through collective offers', () => {
  it('gives nothing through an offer that only names another user\'s survey', async () => {
    const admin = fakeAdmin({ quotes: [quote('attacker')], collective_members: [member('attacker', 'owner')] });
    expect((await checkSurveyAccess(admin, personal, 'attacker')).allowed).toBe(false);
  });

  it('keeps access after a transfer, which changes the offer owner but not its creator', async () => {
    const admin = fakeAdmin({
      quotes: [quote('boss', { created_by: 'victim' }), quote('boss', { created_by: 'victim', collective_id: 'c2' })],
      collective_members: [member('boss', 'owner')],
    });
    expect(await checkSurveyAccess(admin, personal, 'boss')).toMatchObject({ allowed: true, memberRole: 'owner' });
  });
});

describe('surveyLink', () => {
  const tables = { surveys: [personal], quotes: [], collective_members: [member('victim', 'owner')] };

  it('lets the owner link a personal survey anywhere', async () => {
    for (const collectiveId of [null, 'c1'])
      expect((await surveyLink(fakeAdmin(tables), { surveyId: 's1', userId: 'victim', collectiveId })).linkable).toBe(true);
  });

  it('refuses someone else\'s personal survey', async () => {
    for (const collectiveId of [null, 'c1'])
      expect((await surveyLink(fakeAdmin(tables), { surveyId: 's1', userId: 'attacker', collectiveId })).linkable).toBe(false);
  });
});

describe('pre-check hand-over and closed cards', () => {
  it('lists only answered questions, then the note', () => {
    expect(preCheckText({
      questions: [{ id: 1, text: 'Size?' }, { id: 2, text: 'Floor?' }],
      answers: [{ question_id: 1, value: '8 m2' }],
      client_note: ' call first ',
    })).toBe('Size?\n8 m2\n\ncall first');
  });

  it('marks a card the user closed, whatever its documents say', () => {
    const projects = [{ id: 'p', job_id: 'j', status: 'active' }];
    const [group] = buildProjectGroups({ projects, jobs: [{ id: 'j', closed_at: '2026-12-25' }] });
    expect(group).toMatchObject({ closed: true, closedByUser: true, badge: 'closed' });
  });
});
