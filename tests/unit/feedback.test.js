import { readdirSync, readFileSync } from 'node:fs'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { apiFetch } from '@/lib/apiFetch'
import { fetchJson } from '@/lib/api'
import { kindOf, readableServerMessage } from '@/lib/errors'
import { connectFeedback, dialogOpened, FALLBACK_DELAY } from '@/lib/feedbackBus'
import { lockScroll } from '@/lib/scrollLock'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let shown, disconnect
const settle = () => vi.advanceTimersByTimeAsync(FALLBACK_DELAY + 1)

beforeEach(() => {
  vi.useFakeTimers()
  shown = []
  disconnect = connectFeedback(e => shown.push(e), key => `t:${key}`)
})
afterEach(() => { disconnect(); vi.useRealTimers(); vi.unstubAllGlobals() })

const stub = impl => vi.stubGlobal('fetch', vi.fn(impl))

describe('error kinds', () => {
  it('names the cases that need their own handling', () => {
    expect(kindOf(403, { read_only: true })).toBe('readonly')
    expect(kindOf(403, { error: 'collective_frozen' })).toBe('frozen')
    expect(kindOf(500, null)).toBe('server')
    expect(kindOf(422, { error: 'x' })).toBe('rejected')
  })
  it('never shows slugs or server failures as text', () => {
    expect(readableServerMessage(403, { error: 'too_many_members' })).toBeNull()
    expect(readableServerMessage(500, { error: 'relation does not exist' })).toBeNull()
    expect(readableServerMessage(400, { error: 'Name is required' })).toBe('Name is required')
  })
})

describe('apiFetch', () => {
  it('reports a refused write and leaves the response readable', async () => {
    stub(async () => json(403, { error: 'Not your document' }))
    const res = await apiFetch('/api/quotes/1', { method: 'DELETE' })
    expect(await res.json()).toEqual({ error: 'Not your document' })
    await settle()
    expect(shown.map(e => e.message)).toEqual(['Not your document'])
  })
  it('stays quiet when the screen shows its own dialog', async () => {
    stub(async () => json(400, { error: 'Bad input here' }))
    await apiFetch('/api/quotes', { method: 'POST' })
    const close = dialogOpened()
    await settle()
    close()
    expect(shown).toEqual([])
  })
  it('turns a dropped connection into a translated error and still throws', async () => {
    stub(async () => { throw new TypeError('Failed to fetch') })
    await expect(apiFetch('/api/projects', { method: 'POST' })).rejects.toMatchObject({ kind: 'network', message: 't:networkWrite' })
    await settle()
    expect(shown).toHaveLength(1)
  })
  it('gives a message instead of an HTML error page', async () => {
    stub(async () => new Response('<html>Bad gateway</html>', { status: 502 }))
    const res = await apiFetch('/api/projects', { method: 'POST' })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 't:server' })
  })
  it('does not report expected reads, quiet calls or background calls', async () => {
    stub(async () => json(404, { error: 'Not found here' }))
    await apiFetch('/api/surveys/1')
    await apiFetch('/api/surveys/1', { method: 'PATCH', quiet: true })
    await apiFetch('/api/checkout/activate', { method: 'POST' })
    await settle()
    expect(shown).toEqual([])
  })
  it('limits the wait for reads, never for writes', async () => {
    stub(async () => json(200, {}))
    await apiFetch('/api/a')
    await apiFetch('/api/a', { method: 'POST' })
    expect(fetch.mock.calls[0][1].signal).toBeDefined()
    expect(fetch.mock.calls[1][1].signal).toBeUndefined()
  })
  it('sends uploads through fetchJson untouched', async () => {
    stub(async () => json(200, {}))
    const body = new FormData()
    await fetchJson('/api/upload', { method: 'POST', body })
    expect(fetch.mock.calls[0][1].body).toBe(body)
  })
})

describe('one way to call our API', () => {
  // A raw fetch has no timeout, no message and fails silently (docs/design/feedback.md).
  // Public pages outside [locale] have no provider yet.
  const EXEMPT = /^src[\\/](app[\\/](api|portal|pro|p|precheck|invitations|ertekeles|checkout-popup-success)[\\/]|proxy\.js|lib[\\/](apiFetch\.js|waAssistant))/
  it('has no raw fetch to /api/ in client code', () => {
    const offenders = readdirSync('src', { recursive: true })
      .map(file => `src/${file}`)
      .filter(file => /\.jsx?$/.test(file) && !EXEMPT.test(file))
      .filter(file => /(^|[^.\w])fetch\(\s*[`'"]\/api\//.test(readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '')))
    expect(offenders).toEqual([])
  })
})

describe('scroll lock', () => {
  it('stays locked until the last dialog closes', () => {
    const style = {}
    vi.stubGlobal('window', { scrollY: 40, scrollTo: vi.fn() })
    vi.stubGlobal('document', { body: { style } })
    const sheet = lockScroll()
    const alert = lockScroll()
    alert(); alert()
    expect(style.position).toBe('fixed')
    sheet()
    expect(style.position).toBe('')
    expect(window.scrollTo).toHaveBeenCalledWith(0, 40)
  })

  it('does not scroll the next page when a dialog closes by navigating away', () => {
    const window = { scrollY: 40, scrollTo: vi.fn(), location: { pathname: '/a' } }
    vi.stubGlobal('window', window)
    vi.stubGlobal('document', { body: { style: {} } })
    const sheet = lockScroll()
    window.location.pathname = '/b'
    sheet()
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })
})
