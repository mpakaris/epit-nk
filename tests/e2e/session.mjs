// A browser already signed in as one test account, in Hungarian.
import { open, alias, BASE, PASSWORD, SHOTS } from './lib.mjs';
export async function session(role, { phone = false, audio } = {}) {
  const s = await open({ phone, locale: 'hu', audio });
  const { page } = s;
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 90000 });
  await page.getByText(/^(Belépés|Bejelentkezés|Log in)$/).filter({ visible: true }).first().click();
  await page.locator('input.auth-input[type=email]:visible').fill(alias(role));
  await page.locator('input.auth-input[type=password]:visible').fill(PASSWORD);
  await page.locator('button[type=submit]:visible').click();
  await page.waitForURL(/dashboard/, { timeout: 60000 });
  return {
    ...s,
    go: async path => { await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 90000 }); await page.waitForTimeout(4000); },
    shot: name => page.screenshot({ path: `${SHOTS}/${name}.png` }),
  };
}

/** Records from the fake microphone: tap the mic that opens the panel, start, wait, stop. Returns the HTTP status of the transcription. */
export async function dictate(page, opener, seconds = 12) {
  await opener.click(); await page.waitForTimeout(1500);
  const big = () => page.locator('button:visible:has(svg.lucide-mic), button:visible:has(svg.lucide-square), button:visible:has(svg.lucide-mic-off)').last();
  const done = page.waitForResponse(r => r.url().includes('/api/transcribe'), { timeout: 90000 }).then(r => r.status(), () => null);
  await big().click(); await page.waitForTimeout(seconds * 1000);
  if (await big().count()) await big().click().catch(() => {});
  const status = await done; await page.waitForTimeout(2500);
  return status;
}
