// QUO-07/08: send a quote to the test client. Leaves the client and quote in place for the portal cases.
import { signIn } from './api.mjs';
import { alias } from './lib.mjs';
const me = await signIn('premium'); const stranger = await signIn('basic');
const show = (name, ok, extra = '') => console.log(ok ? 'ok  ' : 'FAIL', name, extra);
let r = await me.api('POST', '/api/quotes', { title: 'E2E kiküldött ajánlat', tax_percent: 27 }); const q = r.json.quote?.id || r.json.id; const Q = `/api/quotes/${q}`;
r = await me.api('POST', `${Q}/send`, {}); show('QUO-08 no client email gives a message', r.status === 400, `${r.status} ${r.text}`);
r = await me.api('POST', '/api/clients', { name: 'E2E Ügyfél', email: alias('client'), gdprConsent: true });
const c = r.json?.client?.id || r.json?.id; show('client ready', !!c, `${r.status} ${r.text.slice(0, 80)}`);
await me.api('PATCH', Q, { client_id: c });
r = await me.api('POST', `${Q}/sections`, { name: 'Fürdő' }); const s = r.json.section?.id || r.json.id;
await me.api('POST', `${Q}/entries`, { section_id: s, entry_type: 'labour', work_description: 'Csempézés', quantity: 6, unit: 'm2', unit_price: 5000, amount_huf: 30000 });
show('stranger cannot send', (await stranger.api('POST', `${Q}/send`, { to_email: alias('basic') })).status >= 403);
r = await me.api('POST', `${Q}/send`, {}); show('QUO-07 sent', r.status === 200 && r.json.quote?.status === 'sent', `${r.status} ${r.json?.sentTo || r.text}`);
console.log({ quote: q, client: c });
