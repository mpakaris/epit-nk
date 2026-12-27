// PAY-10: open the Creem customer portal from the subscription page. Usage: node portal.mjs <role>
import { session } from './session.mjs';
const role = process.argv[2];
const s = await session(role); const { page, context } = s;
await s.go('elofizetes');
const popup = context.waitForEvent('page', { timeout: 20000 }).catch(() => null);
await page.getByRole('button', { name: 'Fizetési adatok kezelése' }).click();
const tab = (await popup) || page;
await tab.waitForTimeout(12000);
await tab.screenshot({ path: `${process.env.E2E_SHOTS}/pay-portal.png` });
console.log('opened in', tab === page ? 'same window' : 'new tab', new URL(tab.url()).host, (await tab.locator('body').innerText()).split('\n').filter(Boolean).join(' | ').slice(0, 700));
console.log(s.problems);
await s.browser.close();
