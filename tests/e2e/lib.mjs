// Shared helpers for the end-to-end scripts. See docs/testing/README.md.
import { chromium, devices } from 'playwright';
import { readFileSync, mkdirSync } from 'fs';

const env = Object.fromEntries(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8')
  .split('\n').map(l => l.match(/^([^#=]+)=(.*)$/)).filter(Boolean)
  .map(m => [m[1].trim(), m[2].trim().replace(/^["']|["']$/g, '')]));

// ngrok is only needed for payment webhooks (it has a traffic limit)
export const BASE = process.env.E2E_BASE || 'http://localhost:3000';
export const PASSWORD = env.E2E_PASSWORD;
export const SHOTS = process.env.E2E_SHOTS || '/tmp/e2e-shots';
mkdirSync(SHOTS, { recursive: true });

/** Only test aliases may ever be used by a script. */
export function alias(role) {
  if (!/^(free|basic|premium|worker1|worker2|client|new\d+)$/.test(role)) throw new Error(`Not a test role: ${role}`);
  return `info+${role}@mppm-consulting.com`;
}

/** audio: a WAV file that the microphone "hears", for the voice cases (make one with `say` and `afconvert`). */
export async function open({ phone = false, locale = 'en', audio } = {}) {
  const browser = await chromium.launch(audio ? { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${audio}`] } : {});
  const context = await browser.newContext({
    ...(phone ? devices['iPhone 13'] : { viewport: { width: 1280, height: 900 } }),
    defaultBrowserType: undefined,
  });
  // Only for our own host: on third-party requests the header breaks CORS (it stopped the card fields)
  await context.route(`${BASE}/**`, route => route.continue({ headers: { ...route.request().headers(), 'ngrok-skip-browser-warning': '1' } }));
  if (audio) await context.grantPermissions(['microphone'], { origin: BASE });
  await context.addCookies([{ name: 'NEXT_LOCALE', value: locale, url: BASE }]);
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(`page error: ${e.message}`));
  page.on('response', r => { if (r.url().startsWith(BASE) && r.status() >= 400) problems.push(`${r.status()} ${r.url().slice(BASE.length)}`); });
  return { browser, context, page, problems };
}
