// PAY-14 and PAY-15: cancel Premium in the app, then resume. Usage: node cancel-resume.mjs <role>
import { session } from './session.mjs';
const s = await session(process.argv[2]); const { page } = s;
const text = async () => (await page.locator('body').innerText()).split('\n').filter(l => /lemond|aktív|fizetés|csomag|megújul|visszaáll/i.test(l)).slice(0, 14).join(' | ');
const confirm = async () => { await page.waitForTimeout(2000); const d = page.locator('.modal-overlay').last(); console.log('dialog:', (await d.innerText()).split('\n').filter(Boolean).join(' | ').slice(0, 300)); await d.getByRole('button').last().click(); await page.waitForTimeout(9000); };
await s.go('elofizetes'); console.log('before:', await text()); await s.shot('pay-before-cancel');
await page.getByRole('button', { name: 'Prémium lemondása' }).first().click(); await confirm();
await s.go('elofizetes'); console.log('cancelled:', await text()); await s.shot('pay-cancelled');
await page.getByRole('button', { name: /Előfizetés (folytatása|visszaállítása)|Visszaállítás|Folytatás|Újraaktiválás/ }).first().click();
await page.waitForTimeout(2000); if (await page.locator('.modal-overlay').count()) await confirm(); else await page.waitForTimeout(8000);
await s.go('elofizetes'); console.log('resumed:', await text()); await s.shot('pay-resumed');
console.log(s.problems);
await s.browser.close();
