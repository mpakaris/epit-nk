// GATE-05 desktop: the upgrade dialog opened from the Enquiries header.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const { browser, page, problems } = await open({ locale: 'hu' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText(/^(Belépés|Bejelentkezés|Log in)$/).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias('free'));
await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
await page.locator('button[type=submit]:visible').click();
await page.waitForURL(/dashboard/, { timeout: 60000 });
await page.goto(`${BASE}/elozetesek`, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByRole('button', { name: /Prémium aktiválása/ }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${SHOTS}/gate05-desk.png` });
console.log(problems);
await browser.close();
