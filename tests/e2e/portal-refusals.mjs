// POR-06: a signed-in client (state from portal-client.mjs) and another account's quotes.
import { readFileSync } from 'fs';
import { signIn } from './api.mjs';
import { BASE, SHOTS } from './lib.mjs';
const show = (name, ok, extra = '') => console.log(ok ? 'ok  ' : 'FAIL', name, extra);
const cookie = JSON.parse(readFileSync(`${SHOTS}/../portal-state.json`)).cookies.map(c => `${c.name}=${c.value}`).join('; ');
const portal = (method, path, body, withCookie = true) => fetch(BASE + path, { method, headers: { 'ngrok-skip-browser-warning': '1', ...(withCookie && { cookie }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }).then(r => r.status);

const other = await signIn('basic');
const made = await other.api('POST', '/api/quotes', { title: 'E2E másik ajánlat', collective_id: null });
const id = made.json?.quote?.id || made.json?.id;
show('other account quote made', !!id, made.status);
show('PDF of another quote refused', [403, 404].includes(await portal('GET', `/api/portal/quotes/${id}/pdf`)));
show('accepting another quote refused', [400, 403, 404].includes(await portal('POST', `/api/portal/quotes/${id}/respond`, { action: 'accepted' })));
show('PDF without a session refused', (await portal('GET', '/api/portal/quotes/bea6fc81-db75-4970-a555-5592144e9c4b/pdf', null, false)) === 401);
show('portal data without a session refused', (await portal('GET', '/api/portal/data', null, false)) === 401);
await other.api('DELETE', `/api/quotes/${id}`);
