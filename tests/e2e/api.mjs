// Signed-in API client for the test accounts (same cookies a browser would hold).
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { alias, BASE, PASSWORD } from './lib.mjs';
const { createServerClient } = createRequire(import.meta.url)('@supabase/ssr');
const env = Object.fromEntries(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8')
  .split('\n').map(l => l.match(/^([^#=]+)=(.*)$/)).filter(Boolean)
  .map(m => [m[1].trim(), m[2].trim().replace(/^["']|["']$/g, '')]));

export async function signIn(role) {
  const jar = new Map();
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: l => l.forEach(c => jar.set(c.name, c.value)) },
  });
  const { data, error } = await supabase.auth.signInWithPassword({ email: alias(role), password: PASSWORD });
  if (error) throw new Error(`${role}: ${error.message}`);
  await new Promise(r => setTimeout(r, 300));
  const cookie = [...jar].map(([n, v]) => `${n}=${encodeURIComponent(v)}`).join('; ');
  const api = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method, redirect: 'manual', signal: AbortSignal.timeout(120000),
      headers: { cookie, 'ngrok-skip-browser-warning': '1', ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text: text.slice(0, 160) };
  };
  return { id: data.user.id, api, cookie };
}
