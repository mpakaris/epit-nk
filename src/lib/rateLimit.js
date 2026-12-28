/**
 * Lightweight in-process rate limiter.
 * Works per-instance (sufficient for Vercel's single-region deployments).
 * Uses a sliding window approach with automatic cleanup.
 */

const windows = new Map(); // key → [timestamp, ...]

export function rateLimit(key, { limit = 10, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const cutoff = now - windowMs;

  const hits = (windows.get(key) || []).filter(t => t > cutoff);
  hits.push(now);
  windows.set(key, hits);

  // Prevent memory growth — prune stale keys every ~1000 checks
  if (Math.random() < 0.001) {
    for (const [k, v] of windows) {
      if (v.every(t => t <= cutoff)) windows.delete(k);
    }
  }

  return { allowed: hits.length <= limit, remaining: Math.max(0, limit - hits.length) };
}

/**
 * The visitor's IP for rate limiting. Only headers Vercel sets itself: anything else
 * (cf-connecting-ip and the like) can be made up by the visitor. If a proxy is ever put
 * in front of the app, change this, or everyone shares the proxy's limit.
 */
export function getClientIp(request) {
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}
