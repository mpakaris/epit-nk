// Phone: the gated screens and the new-document menu for one plan.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const role = process.argv[2];
const { browser, page, problems } = await open({ phone: true, locale: 'hu' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText(/^(Belépés|Bejelentkezés|Log in)$/).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias(role));
await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
await page.locator('button[type=submit]:visible').click();
await page.waitForURL(/dashboard/, { timeout: 60000 });
const shot = async name => { await page.waitForTimeout(3000); await page.screenshot({ path: `${SHOTS}/${role}-m-${name}.png` }); };
const go = async path => { await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 90000 }); await page.waitForTimeout(4000); };
// the floating + is the lowest button on the right
const plus = async () => { const all = await page.locator('button:visible').all(); let best, y = 0; for (const b of all) { const r = await b.boundingBox(); if (r && r.x > 260 && r.y > y) { best = b; y = r.y; } } await best.click(); };
await go('dashboard'); await plus(); await shot('menu');
console.log('menu:', (await page.locator('body').innerText()).split('\n').slice(-22).join(' | '));
await go('naptar'); await plus(); await shot('tap-calendar');
await go('kollektivak'); await plus(); await shot('tap-new-team');
await go('kollektivak'); await page.getByRole('button', { name: 'Meghívás' }).click(); await shot('tap-invite');
await go('elozetesek'); console.log('enquiries ends at', page.url().slice(BASE.length));
console.log(role, [...new Set(problems)]);
await browser.close();
