// AUTH-06 in Hungarian.
import { open, alias, BASE, SHOTS } from './lib.mjs';
const { browser, page } = await open({ phone: true, locale: 'hu' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText(/^(Belépés|Bejelentkezés|Log in)$/).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias('premium'));
await page.locator('input.auth-input[type=password]:visible').fill('wrong-password-1');
await page.locator('button[type=submit]:visible').click();
await page.waitForTimeout(8000);
await page.screenshot({ path: `${SHOTS}/auth06-hu.png` });
const text = await page.locator('body').innerText();
console.log({ hungarian: text.includes('Hibás e-mail vagy jelszó.'), english: /Invalid login/.test(text) });
await browser.close();
