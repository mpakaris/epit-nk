// Visit the gated screens as one plan and take a picture of each, desktop or phone.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const [role, device] = process.argv.slice(2);
const { browser, page, problems } = await open({ phone: device === 'phone' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText('Log in', { exact: true }).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias(role));
await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
await page.locator('button[type=submit]:visible').click();
await page.waitForURL(/dashboard/, { timeout: 60000 });
for (const path of ['dashboard', 'elozetesek', 'naptar', 'kollektivak', 'weboldalam', 'sablonok']) {
  await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: `${SHOTS}/${role}-${device || 'desk'}-${path}.png` });
}
console.log(role, device || 'desk', [...new Set(problems)]);
await browser.close();
