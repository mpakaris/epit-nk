import { describe, it, expect } from 'vitest';
import { projectAccess } from '../../src/lib/projectAccess';

const project = { id: 'p', owner_id: 'owner', created_by: 'owner', collective_id: 'c' };
function db({ memberships = {}, projectMembers = [], found = project } = {}) {
  return { from: table => {
    const where = {};
    const q = {
      select: () => q, is: () => q,
      eq: (k, v) => { where[k] = v; return q; },
      maybeSingle: async () => ({ data:
        table === 'projects' ? found
        : table === 'collective_members' ? (memberships[where.user_id] ? { role: memberships[where.user_id] } : null)
        : projectMembers.includes(where.user_id) ? { user_id: where.user_id } : null }),
    };
    return q;
  } };
}
const rights = async (admin, user, role = 'user') => {
  const { canView, canManage } = await projectAccess(admin, 'p', user, role);
  return [canView, canManage];
};

describe('projectAccess', () => {
  const admin = db({ memberships: { boss: 'owner', helper: 'contributor' }, projectMembers: ['guest'] });
  it('lets owner, collective owner and superadmin manage', async () => {
    expect(await rights(admin, 'owner')).toEqual([true, true]);
    expect(await rights(admin, 'boss')).toEqual([true, true]);
    expect(await rights(admin, 'x', 'superadmin')).toEqual([true, true]);
  });
  it('lets contributors and project members only view', async () => {
    expect(await rights(admin, 'helper')).toEqual([true, false]);
    expect(await rights(admin, 'guest')).toEqual([true, false]);
  });
  it('gives strangers and deleted projects nothing', async () => {
    expect(await rights(admin, 'stranger')).toEqual([false, false]);
    expect(await rights(db({ found: null }), 'owner')).toEqual([false, false]);
  });
});
