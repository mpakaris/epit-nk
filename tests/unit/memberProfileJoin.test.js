import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// collective_members points at profiles twice (user_id, invited_by), so a bare
// `profiles(...)` join is rejected by the database and the caller gets no rows.
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : /\.jsx?$/.test(e.name) ? [p] : [];
  });
}

describe('joins from collective_members to profiles', () => {
  it('name the foreign key', () => {
    const bad = [];
    for (const file of files('src')) {
      const source = fs.readFileSync(file, 'utf8');
      for (const [chain] of source.matchAll(/from\('collective_members'\)\s*(\/\/[^\n]*\s*)*\.select\(\s*'[^']*'/g)) {
        if (/[ ,']profiles\(/.test(chain)) bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });
});
