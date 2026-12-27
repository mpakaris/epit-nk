// AUTH-08: open the reset link, set the password, then try the same link again.
import { open, PASSWORD, SHOTS, BASE } from './lib.mjs';
const link = process.argv[2];
for (const attempt of ['first', 'reuse']) {
  const { browser, page, problems } = await open({ phone: true });
  await page.goto(link, { waitUntil: 'networkidle', timeout: 90000 });
  const fields = page.locator('input[type=password]:visible');
  await fields.first().waitFor();
  for (const f of await fields.all()) await f.fill(PASSWORD);
  await page.locator('button[type=submit]:visible').click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${SHOTS}/auth08-${attempt}.png` });
  console.log(attempt, { url: page.url().slice(BASE.length).split('?')[0], problems });
  await browser.close();
}
