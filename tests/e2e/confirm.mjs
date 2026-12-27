// Open a confirmation link in the same kind of browser and record where it lands.
// Usage: node tests/e2e/confirm.mjs <role> <link> [phone]
import { open, alias, SHOTS } from './lib.mjs';
const [role, link, device] = process.argv.slice(2);
alias(role);
const { browser, page, problems } = await open({ phone: device === 'phone' });
await page.goto(link, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(8000);
await page.screenshot({ path: `${SHOTS}/confirm-${role}.png` });
console.log({ url: page.url().replace(/(code|token)=[^&#]+/g, '$1=…'), text: (await page.locator('body').innerText()).slice(0, 700), problems });
await browser.close();
