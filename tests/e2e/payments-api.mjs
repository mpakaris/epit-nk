// PAY-07, PAY-22, PAY-23. Usage: node payments-api.mjs <subscription id of the "free" test account>
import { readFileSync } from 'fs';
import { signIn } from './api.mjs';
import { BASE } from './lib.mjs';
const sub = process.argv[2];
const env = readFileSync(new URL('../../.env.local', import.meta.url), 'utf8');
const product = name => env.match(new RegExp(`^${name}=(.*)$`, 'm'))[1].trim().replace(/^["']|["']$/g, '');
const show = (id, r, want) => console.log(r.status === want ? 'ok  ' : 'FAIL', id, 'want', want, 'got', r.status, r.json?.code || r.json?.error || '');

const owner = await signIn('free');
for (const name of ['NEXT_PUBLIC_CREEM_BASIC_PRODUCT_ID', 'NEXT_PUBLIC_CREEM_PREMIUM_PRODUCT_ID'])
  show(`PAY-07 second ${name.split('_')[3].toLowerCase()} plan`, await owner.api('POST', '/api/checkout', { productId: product(name) }), 409);

const stranger = await signIn('premium');
for (const route of ['cancel', 'resume', 'status'])
  show(`PAY-23 ${route} someone else's`, await stranger.api('POST', `/api/subscriptions/${route}`, { subscriptionId: sub }), 403);

for (const [label, headers] of [['no signature', {}], ['wrong signature', { 'creem-signature': 'a'.repeat(64) }]]) {
  const res = await fetch(`${BASE}/api/webhooks/creem`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ eventType: 'subscription.canceled', object: { id: sub } }) });
  show(`PAY-22 ${label}`, { status: res.status }, 401);
}
