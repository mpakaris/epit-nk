// QUO and PRJ cases through the API, on the premium test account. Cleans up after itself.
import { signIn } from './api.mjs';
const me = await signIn('premium'); const stranger = await signIn('basic');
const show = (name, ok, extra = '') => console.log(ok ? 'ok  ' : 'FAIL', name, extra);
const idOf = r => r.json?.quote?.id || r.json?.project?.id || r.json?.section?.id || r.json?.entry?.id || r.json?.id;
const one = r => r.json?.quote || r.json?.project || r.json;

let r = await me.api('POST', '/api/quotes', { title: ' ' }); show('QUO empty title', r.status === 400, r.status);
r = await me.api('POST', '/api/quotes', { title: 'E2E ajánlat QUO', tax_percent: 27 }); const q = idOf(r); const Q = `/api/quotes/${q}`;
show('QUO-01 blank draft', r.status < 300 && one(r)?.status === 'draft', `${r.status} ${one(r)?.status} ${one(r)?.offer_number}`);
r = await me.api('PATCH', Q, { title: '' }); show('empty title on edit refused', r.status === 400, r.status);
r = await me.api('PATCH', Q, { title: 'E2E ajánlat QUO', status: 'nonsense' }); show('unknown status refused', r.status === 400, `${r.status} ${r.text}`);
r = await me.api('PATCH', Q, { status: 'accepted' }); show('accept only through /accept', r.status === 400, r.status);
r = await me.api('PATCH', Q, { tax_percent: -50 }); show('negative tax refused', r.status === 400, r.status);
await me.api('PATCH', Q, { tax_percent: 27, status: 'draft' });
r = await me.api('POST', `${Q}/sections`, { name: 'Fürdő', width_m: 2, length_m: 3 }); const s = idOf(r); show('QUO-04 add section', r.status < 300, r.status);
const entry = { section_id: s, entry_type: 'labour', work_description: 'Csempézés', quantity: 6, unit: 'm2', unit_price: 5000, amount_huf: 30000 };
r = await me.api('POST', `${Q}/entries`, entry); const e = idOf(r); show('QUO-04 add item', r.status === 201, r.status);
r = await me.api('PATCH', `${Q}/entries/${e}`, { quantity: 2.5, amount_huf: 12500 }); show('QUO-05 decimal amount', r.status === 200, `${r.status} ${r.text}`);
r = await me.api('POST', `${Q}/entries`, { ...entry, amount_huf: undefined }); show('missing amount gives a message, not a crash', r.status === 400, `${r.status} ${r.text}`);
r = await me.api('POST', `${Q}/entries`, { ...entry, amount_huf: 1e15 }); show('absurd amount handled', r.status < 500, `${r.status} ${r.text}`);
if (idOf(r)) await me.api('DELETE', `${Q}/entries/${idOf(r)}`);
show('stranger reads', (await stranger.api('GET', Q)).status >= 403);
show('stranger edits', (await stranger.api('PATCH', Q, { title: 'x' })).status >= 403);
show('stranger adds item', (await stranger.api('POST', `${Q}/entries`, entry)).status >= 403);
show('stranger deletes item', (await stranger.api('DELETE', `${Q}/entries/${e}`)).status >= 403);
r = await me.api('POST', `${Q}/duplicate`, {}); const copy = idOf(r) || r.json?.newQuoteId; show('QUO-03 duplicate', r.status < 300 && !!copy, `${r.status} ${r.text.slice(0, 60)}`);
r = await me.api('POST', `${Q}/accept`, {}); const r2 = await me.api('POST', `${Q}/accept`, {});
const p = r.json?.project?.id || r.json?.projectId; show('QUO-11 project from quote', !!p, `${r.status} ${r.text.slice(0, 80)}`);
show('QUO-11 second tap makes no second project', (r2.json?.project?.id || r2.json?.projectId || p) === p, `${r2.status} ${r2.text.slice(0, 80)}`);
r = await me.api('POST', '/api/projects', { name: ' ' }); show('PRJ empty name', r.status === 400, r.status);
r = await me.api('POST', '/api/projects', { name: 'E2E projekt blank' }); const p2 = idOf(r); show('PRJ-01 blank', r.status < 300, r.status);
if (p2) {
  r = await me.api('PATCH', `/api/projects/${p2}`, { name: '' }); show('empty project name on edit refused', r.status === 400, `${r.status} ${r.text.slice(0, 80)}`);
  show('stranger reads project', (await stranger.api('GET', `/api/projects/${p2}`)).status >= 403);
  show('stranger deletes project', (await stranger.api('DELETE', `/api/projects/${p2}`)).status >= 403);
  show('PRJ-15 delete', (await me.api('DELETE', `/api/projects/${p2}`)).status === 200);
}
for (const id of [p].filter(Boolean)) await me.api('DELETE', `/api/projects/${id}`);
for (const id of [copy, q].filter(Boolean)) show('QUO-16 delete', (await me.api('DELETE', `/api/quotes/${id}`)).status === 200);
