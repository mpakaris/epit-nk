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
for (const path of ['dashboard', 'elozetesek', 'naptar', 'kollektivak']) {
  await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${SHOTS}/${role}-m-${path}.png` });
}
console.log(role, [...new Set(problems)]);
await browser.close();
