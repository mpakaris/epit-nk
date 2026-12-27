// PAY-16: Basic to Premium from the subscription page. Usage: node upgrade.mjs <role>
import { session } from './session.mjs';
const s = await session(process.argv[2]); const { page } = s;
await s.go('elofizetes');
await page.getByRole('button', { name: 'Váltás Prémiumra' }).first().click();
await page.waitForTimeout(3000); await s.shot('pay-upgrade-ask');
const dialog = page.locator('.modal-overlay, .msheet, [role=dialog]').last();
console.log('dialog:', (await dialog.innerText().catch(() => '')).split('\n').filter(Boolean).join(' | '));
await dialog.getByRole('button').last().click();
await page.waitForTimeout(15000); await s.shot('pay-upgraded');
console.log('after:', (await page.locator('body').innerText()).split('\n').filter(Boolean).join(' | ').slice(0, 700));
console.log(s.problems);
await s.browser.close();
