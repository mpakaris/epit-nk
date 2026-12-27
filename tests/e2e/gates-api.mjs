// GATE-01/02/03/05/08/15, server side. Run after the three accounts are on their plans.
import { signIn } from './api.mjs';
const day = '2027-01-15';
const actions = [
  ['GATE-01 survey', '/api/surveys', r => ({ title: `E2E ${r} survey` }), ['basic', 'premium']],
  ['GATE-02 quote', '/api/quotes', r => ({ title: `E2E ${r} quote` }), ['basic', 'premium']],
  ['GATE-03 project', '/api/projects', r => ({ name: `E2E ${r} project` }), ['basic', 'premium']],
  ['GATE-05 pre-check', '/api/pre-checks', r => ({ title: `E2E ${r} pre-check` }), ['premium']],
  ['GATE-08 appointment', '/api/appointments', r => ({ title: `E2E ${r} appointment`, date: day }), ['basic', 'premium']],
  ['GATE-15 collective', '/api/collectives', r => ({ name: `E2E ${r} team` }), ['premium']],
];
for (const role of ['free', 'basic', 'premium']) {
  const { api } = await signIn(role);
  await api('GET', '/api/auth/profile');
  for (const [name, path, body, allowed] of actions) {
    const r = await api('POST', path, body(role));
    const want = allowed.includes(role);
    const ok = want ? r.status < 300 : r.status === 403;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${role.padEnd(8)}${name.padEnd(22)}want ${want ? 'allowed' : 'refused'} got ${r.status} ${ok ? '' : r.text}`);
  }
}
