import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const dir = join(process.cwd(), 'supabase/migrations');

/** The newest migration that defines handle_new_user. */
function latestSignupTrigger() {
  const sql = readdirSync(dir).filter(f => f.endsWith('.sql')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .map(f => readFileSync(join(dir, f), 'utf8'))
    .filter(s => /CREATE OR REPLACE FUNCTION (public\.)?handle_new_user\s*\(/i.test(s))
    .pop();
  return sql.match(/FUNCTION (?:public\.)?handle_new_user[\s\S]*?\$\$;/i)[0];
}

describe('signup trigger', () => {
  it('does not insert a column that was dropped from profiles', () => {
    const columns = latestSignupTrigger().match(/INSERT INTO public\.profiles\s*\(([^)]*)\)/i)[1];
    expect(columns).not.toContain('trial_started_at');
  });

  it('never takes role or collective from signup metadata', () => {
    expect(latestSignupTrigger()).not.toMatch(/raw_user_meta_data->>'(role|collective_id)'/);
  });
});
