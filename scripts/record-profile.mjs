// Records a phone-sized video and a screenshot of one public Google Maps profile.
//   node scripts/record-profile.mjs "<Google Maps link from the tool>" [output folder]
// Local use only, for one profile at a time: Google's Maps terms restrict automated access.
import { chromium, devices } from 'playwright';
import os from 'node:os';
import path from 'node:path';

const [link, out = path.join(os.homedir(), 'Desktop', 'profile-recordings')] = process.argv.slice(2);
if (!/^https:\/\/www\.google\.com\/maps\?cid=\d+$/.test(link || '')) {
  console.error('Give the profile link, e.g. "https://www.google.com/maps?cid=123"');
  process.exit(1);
}
const id = link.split('cid=')[1];
const size = { width: 390, height: 844 };

const browser = await chromium.launch();
// A narrow desktop window: the phone version of Maps pushes people to the app instead
const context = await browser.newContext({ viewport: size, locale: 'hu-HU', recordVideo: { dir: out, size }, userAgent: devices['Desktop Chrome'].userAgent });
const page = await context.newPage();
try {
  await page.goto(`${link}&hl=hu`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  const refuse = page.getByRole('button', { name: /Az összes elutasítása|Reject all/ }).first();
  if (await refuse.isVisible({ timeout: 8000 }).catch(() => false)) await refuse.click();
  await page.locator('h1').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(out, `${id}.png`) });
  await page.mouse.move(size.width / 2, size.height / 2);
  for (let i = 0; i < 8; i += 1) {
    await page.mouse.wheel(0, 350);
    await page.waitForTimeout(900);
  }
} finally {
  await context.close();
  await page.video().saveAs(path.join(out, `${id}.webm`));
  await page.video().delete();
  await browser.close();
}
console.log(`Saved ${id}.png and ${id}.webm in ${out}`);
