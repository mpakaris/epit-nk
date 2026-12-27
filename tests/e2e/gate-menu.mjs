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
for (const item of ['Survey', 'Quote', 'Project', 'Enquiry']) {
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByRole('button', { name: /New document|Új dokumentum/ }).first().click();
  const names = { Survey: /^(Survey|Felmérés)$/, Quote: /^(Quote|Árajánlat|Ajánlat)$/, Project: /^(Project|Projekt)$/, Enquiry: /^(Enquiry|Előzetes|Ügyfél kérés)$/ };
  await page.locator('.modal-overlay').getByText(names[item]).first().click({ timeout: 10000 }).catch(async () => console.log(item, 'menu:', await page.locator('.modal-overlay').innerText()));
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${SHOTS}/${role}-new-${item}.png` });
}
console.log(role, [...new Set(problems)]);
await browser.close();
