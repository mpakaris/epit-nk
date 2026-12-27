// Click what a plan may not use, and take a picture of the answer.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const role = process.argv[2];
const { browser, page, problems } = await open();
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
await page.getByText('Log in', { exact: true }).filter({ visible: true }).first().click();
await page.locator('input.auth-input[type=email]:visible').fill(alias(role));
await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
await page.locator('button[type=submit]:visible').click();
await page.waitForURL(/dashboard/, { timeout: 60000 });
for (const [path, label] of [['dashboard', /New document|Új dokumentum/], ['naptar', /Új időpont|New appointment/], ['kollektivak', /Új kollektíva|New collective/], ['elozetesek', /Prémium aktiválása|Activate Premium/]]) {
  await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(4000);
  const b = page.getByRole('button', { name: label }).or(page.getByRole('link', { name: label })).filter({ visible: true }).first();
  if (await b.count()) await b.click(); else console.log('not found on', path);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${SHOTS}/${role}-click-${path}.png` });
}
console.log(role, [...new Set(problems)]);
await browser.close();
