// AUTH-04 (existing address), AUTH-06 (wrong password), AUTH-10 (sign out, protected page).
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
const text = p => p.locator('body').innerText();
const home = async page => page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
const login = async (page, pw) => {
  await page.getByText('Log in', { exact: true }).filter({ visible: true }).first().click();
  await page.locator('input.auth-input[type=email]:visible').fill(alias('premium'));
  await page.locator('input.auth-input[type=password]:visible').fill(pw);
  await page.locator('button[type=submit]:visible').click();
  await page.waitForTimeout(8000);
};
{ const { browser, page } = await open(); await home(page);
  await page.getByText('Try it free for 14 days').filter({ visible: true }).first().click();
  await page.locator('input.auth-input[type=text]:visible').fill('E2E again');
  await page.locator('input.auth-input[type=email]:visible').fill(alias('premium'));
  const pw = page.locator('input.auth-input[type=password]:visible');
  await pw.nth(0).fill(PASSWORD); await pw.nth(1).fill(PASSWORD);
  for (const b of await page.locator('input[type=checkbox]:visible').all()) await b.check();
  await page.locator('button[type=submit]:visible').click(); await page.waitForTimeout(8000);
  await page.screenshot({ path: `${SHOTS}/auth04.png` });
  console.log('AUTH-04 confirm-your-email shown:', /Confirm your email/.test(await text(page))); await browser.close(); }
{ const { browser, page } = await open({ phone: true, locale: 'hu' }); await home(page); await login(page, 'wrong-password-1');
  await page.screenshot({ path: `${SHOTS}/auth06.png` });
  console.log('AUTH-06 message:', (await text(page)).split('\n').filter(l => /invalid|wrong|incorrect|password/i.test(l)).slice(0, 4)); await browser.close(); }
for (const phone of [false, true]) { const { browser, page } = await open({ phone }); await home(page); await login(page, PASSWORD);
  if (phone) await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  const out = page.getByText('Log out').filter({ visible: true }).first();
  if (!(await out.count())) { await page.screenshot({ path: `${SHOTS}/auth10-${phone}.png` }); console.log('AUTH-10 no log out button found, phone:', phone, page.url().slice(BASE.length)); await browser.close(); continue; }
  await out.click(); await page.waitForTimeout(5000);
  // a confirmation step may follow
  const again = page.getByRole('button', { name: /log out|sign out/i }).filter({ visible: true }); if (await again.count()) { await again.last().click(); await page.waitForTimeout(5000); }
  await page.goto(`${BASE}/projektek`, { waitUntil: 'networkidle' }); await page.waitForTimeout(5000);
  console.log('AUTH-10', phone ? 'phone' : 'desktop', 'protected page ends at', page.url().slice(BASE.length) || '/'); await browser.close(); }
