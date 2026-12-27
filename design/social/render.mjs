// node design/social/render.mjs <name>   (needs <name>.mp3 and <name>.words.json here; stills: add --stills)
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
const name = process.argv[2] ?? 'szaki-test';
const audio = `${dir}${name}.mp3`;
const FPS = 30, RATE = 16000, STEP = RATE / FPS;

// loudness per video frame, 0..1
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', audio, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const frames = Math.ceil(pcm.length / STEP);
const rms = Array.from({ length: frames }, (_, f) => {
  const s = pcm.subarray(Math.floor(f * STEP), Math.floor((f + 1) * STEP));
  return Math.sqrt(s.reduce((a, v) => a + v * v, 0) / (s.length || 1));
});
const peak = [...rms].sort((a, b) => a - b)[Math.floor(frames * 0.95)];
const env = rms.map((v) => Math.min(1, v / peak));

const words = JSON.parse(readFileSync(`${dir}${name}.words.json`, 'utf8'));
let browser, page;
async function open() {
  await browser?.close().catch(() => {});
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(`file://${dir}scene.html`, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.evaluate(([w, e]) => window.init(w, e), [words, env]);
}
const draw = (f) => page.evaluate(([t, i]) => window.render(t, i), [f / FPS, f]);
// the headless browser can die on long renders: start a new one and redo the frame
async function shot(f, opts, tries = 3) {
  try { await draw(f); return await page.screenshot(opts); } catch (err) {
    if (!tries) throw err;
    console.log(`browser restarted at frame ${f}`);
    await open();
    return shot(f, opts, tries - 1);
  }
}
await open();

if (process.argv.includes('--stills')) {
  for (const s of [0.8, 3.6, 5.4, 7.7, 10.5, 12.5, 16.9, 18.3, 21.3]) {
    const f = Math.round(s * FPS);
    await shot(f, { path: `${dir}still-${s}.png` });
  }
} else {
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-i', audio,
    '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', `${dir}${name}.mp4`],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let f = 0; f < frames; f++) {
    const jpg = await shot(f, { type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
}
await browser.close();
