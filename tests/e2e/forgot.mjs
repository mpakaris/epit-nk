// AUTH-07: ask for a password reset mail from the login dialog.
import { open, alias, BASE, SHOTS } from './lib.mjs';
const { browser, page, problems } = await open({ phone: true });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText('Log in', { exact: true }).filter({ visible: true }).first().click();
await page.getByText('Forgot password?').filter({ visible: true }).click();
await page.locator('input.auth-input[type=email]:visible').fill(alias('premium'));
await page.locator('button[type=submit]:visible').click();
await page.waitForTimeout(8000);
await page.screenshot({ path: `${SHOTS}/auth07.png` });
console.log({ text: (await page.locator('.auth-input, body').first().innerText()).match(/.*(sent|check|email).*/gi)?.slice(-4), problems });
await browser.close();
