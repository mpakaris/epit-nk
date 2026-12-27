// CLI and SUR cases through the API, as the Premium test account. Leaves one client and one survey behind.
import { signIn } from './api.mjs';
const me = await signIn('premium');
const other = await signIn('basic');
const show = (id, ok, detail = '') => console.log(ok ? 'ok  ' : 'FAIL', id, detail);
const c = (over = {}) => ({ name: 'E2E Ügyfél', email: 'info+client@mppm-consulting.com', address: 'Teszt utca 1.', gdprConsent: true, ...over });
const make = async over => { const r = await me.api('POST', '/api/clients', c(over)); return r; };
const idOf = r => r.json?.id || r.json?.client?.id || r.json?.survey?.id || r.json?.entry?.id || r.json?.item?.id;

let r = await make(); const client = idOf(r);
show('CLI-01 create', r.status < 300 && !!client, `${r.status} consent: ${JSON.stringify(Object.entries(r.json?.client || r.json || {}).filter(([k]) => /gdpr|consent/i.test(k)))}`);
for (const [label, over] of [['no consent', { gdprConsent: false, email: 'info+client2@mppm-consulting.com' }], ['no name', { name: ' ' }], ['no email', { email: '' }]]) { r = await make(over); show(`CLI-02 ${label}`, r.status === 400, `${r.status} ${r.json?.error}`); }
r = await make({ email: 'not-an-address' }); show('CLI-02 invalid email refused', r.status === 400, String(r.status)); if (idOf(r)) await me.api('DELETE', `/api/clients/${idOf(r)}`);
r = await make({ name: 'x'.repeat(20000), email: 'info+client3@mppm-consulting.com' }); show('CLI-02 very long name refused', r.status >= 400 && r.status < 500, String(r.status)); if (idOf(r)) await me.api('DELETE', `/api/clients/${idOf(r)}`);
r = await make(); show('duplicate email', r.status === 409, String(r.status));
r = await me.api('PATCH', `/api/clients/${client}`, { phone: '+36 1 234 5678' }); show('CLI-03 edit', r.status === 200, String(r.status));
r = await me.api('PATCH', `/api/clients/${client}`, { name: '' }); show('CLI-03 empty name on edit refused', r.status === 400, String(r.status));
await me.api('PATCH', `/api/clients/${client}`, { name: 'E2E Ügyfél' });
for (const m of ['GET', 'PATCH', 'DELETE']) { r = await other.api(m, `/api/clients/${client}`, m === 'PATCH' ? { name: 'x' } : undefined); show(`CLI-07 stranger ${m}`, [403, 404, 405].includes(r.status), String(r.status)); }

r = await me.api('POST', '/api/surveys', { title: ' ' }); show('SUR-02 empty title', r.status === 400, `${r.status} ${r.json?.error}`);
r = await me.api('POST', '/api/surveys', { title: 'E2E felmérés', client_id: client, location: 'Teszt utca 1.' }); const survey = idOf(r); show('SUR-01 create with client', r.status < 300 && !!survey, String(r.status));
r = await other.api('POST', '/api/surveys', { title: 'E2E idegen ügyfél', client_id: client }); show("stranger's client id on a new survey refused", r.status >= 400, String(r.status)); if (idOf(r)) await other.api('DELETE', `/api/surveys/${idOf(r)}`);
const S = `/api/surveys/${survey}`;
r = await me.api('POST', `${S}/entries`, { name: 'Nappali', width_m: '2.5', length_m: '4', height_m: '2.7' }); const room = idOf(r); const e1 = r.json?.entry || r.json; show('SUR-04 room 2.5 x 4', Number(e1?.size_m2) === 10, `${r.status} area ${e1?.size_m2}`);
r = await me.api('PATCH', `${S}/entries/${room}`, { width_m: 3, length_m: 4 }); const e2 = r.json?.entry || r.json; show('SUR-04 new width gives the new area', Number(e2?.size_m2) === 12, `area ${e2?.size_m2} length ${e2?.length_m}`);
r = await me.api('POST', `${S}/items`, { entry_id: room, description: 'Festés', quantity: 10, unit: 'm2' }); const item = idOf(r); show('SUR-05 add item', r.status < 300 && !!item, String(r.status));
r = await me.api('PUT', `${S}/items/${item}`, { quantity: 12 }); show('SUR-05 edit item', r.status === 200 && Number((r.json?.item || r.json)?.quantity) === 12, String(r.status));
r = await other.api('GET', S); show('stranger reads survey', [403, 404].includes(r.status), String(r.status));
r = await other.api('PATCH', S, { title: 'x' }); show('stranger edits survey', [403, 404].includes(r.status), String(r.status));
r = await other.api('POST', `${S}/items`, { entry_id: room, description: 'x' }); show('stranger adds item', [403, 404].includes(r.status), String(r.status));
r = await me.api('POST', `${S}/duplicate`, {}); const copy = idOf(r); show('SUR-15 duplicate', r.status < 300 && !!copy, String(r.status));
if (copy) { const g = await me.api('GET', `/api/surveys/${copy}`); const it = await me.api('GET', `/api/surveys/${copy}/items`); show('SUR-15 copy has room and item', /Nappali/.test(JSON.stringify(g.json)) && /Festés/.test(JSON.stringify(it.json)));
  r = await me.api('DELETE', `/api/surveys/${copy}`); show('SUR-16 delete copy', r.status === 200, String(r.status));
  r = await me.api('GET', `/api/surveys/${copy}`); show('SUR-16 gone after delete', r.status === 404, String(r.status)); }
r = await me.api('DELETE', `${S}/items/${item}`); show('SUR-05 delete item', r.status === 200, String(r.status));
await me.api('DELETE', S); await me.api('DELETE', `/api/clients/${client}`);
console.log('cleaned up', { client, survey, room });
