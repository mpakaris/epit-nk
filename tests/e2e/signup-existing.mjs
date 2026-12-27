// AUTH-04 in Hungarian: sign up with an address that already has an account.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const { browser, page } = await open({ phone: true, locale: 'hu' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText(/^(Belépés|Bejelentkezés|Log in)$/).filter({ visible: true }).first().click();
await page.getByText('Regisztrálj').filter({ visible: true }).click();
await page.locator('input.auth-input[type=text]:visible').fill('E2E again');
await page.locator('input.auth-input[type=email]:visible').fill(alias('premium'));
const pw = page.locator('input.auth-input[type=password]:visible');
await pw.nth(0).fill(PASSWORD); await pw.nth(1).fill(PASSWORD);
for (const box of await page.locator('input[type=checkbox]:visible').all()) await box.check();
await page.locator('button[type=submit]:visible').click();
await page.waitForTimeout(8000);
await page.screenshot({ path: `${SHOTS}/auth04-hu.png` });
const text = await page.locator('body').innerText();
console.log({ newText: text.includes('már van fiókod, jelentkezz be'), invitation: text.includes('meghívó elfogadásához') });
await browser.close();
