// Creem test checkout. Usage: node pay.mjs <role> <Basic|Prémium button text> <card> [<card>...] (test cards only)
import { session } from './session.mjs';
const [role, button, ...cards] = process.argv.slice(2);
const s = await session(role, { phone: !!process.env.PAY_PHONE }); const { page } = s;
await s.go('elofizetes');
if (process.env.PAY_DEBUG) {
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/font/i.test(m.text()) && console.log('CONSOLE', m.text().slice(0, 200)));
  page.on('response', r => r.request().method() === 'POST' && /creem|y\.uno|airwallex/.test(r.url()) && console.log('POST', r.status(), r.url().slice(0, 110)));
}
if (process.env.PAY_PHONE) { await page.getByRole('button', { name: /^Alap\s/ }).click(); await page.waitForTimeout(2000); }
await page.getByRole('button', { name: button }).filter({ visible: true }).last().click();
await page.waitForTimeout(12000);
const creem = () => page.frames().find(f => f.url().includes('creem.io/test/checkout'));
if (!creem()) { await s.shot('pay-none'); console.log('no test checkout', (await page.locator('body').innerText()).slice(-600)); process.exit(1); }
await creem().getByPlaceholder('John Doe').fill('E2E Teszt');
await creem().getByRole('button', { name: /Fizetés folytatása/ }).click();
await page.waitForTimeout(20000);
for (const [i, number] of cards.entries()) {
  const form = () => page.frames().find(f => f.url().includes('card-form'));
  if (!form()) { await creem().getByText('Card', { exact: true }).click(); await page.waitForTimeout(8000); }
  const card = form();
  for (const f of page.frames()) if (await f.locator('input[name=cardHolderName]').count()) await f.locator('input[name=cardHolderName]').fill('E2E Teszt');
  await card.locator('input[name=number]').fill(number);
  await card.locator('input[name=expirationDate]').fill('12/30');
  await card.locator('input[name=cvv]').fill('123');
  await page.waitForTimeout(3000);
  console.log('--- pay click'); await creem().getByRole('button', { name: /^Fizess/ }).click();
  await page.waitForTimeout(45000);
  await s.shot(`pay-result-${i}`);
  console.log((await creem()?.locator('body').innerText().catch(() => ''))?.split('\n').filter(l => /hib|sikert|elutas|declin|error|fail|fedezet|köszön|siker/i.test(l)).slice(0, 5)); console.log('card', number.slice(-4), 'url', page.url().split('/').pop(), 'window', creem() ? 'open' : 'closed');
}
console.log([...new Set(s.problems)].slice(0, 8));
await s.browser.close();
