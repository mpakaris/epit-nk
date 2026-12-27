// Log in a test account with its password and report where it lands. Usage: node tests/e2e/login.mjs <role> [phone]
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const [role, device] = process.argv.slice(2);
const { browser, page, problems } = await open({ phone: device === 'phone' });
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText('Log in', { exact: true }).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias(role));
await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
await page.locator('button[type=submit]:visible').click();
await page.waitForTimeout(15000);
await page.screenshot({ path: `${SHOTS}/login-${role}.png` });
console.log({ url: page.url().slice(BASE.length), problems });
await browser.close();
