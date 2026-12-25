// Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`; x-cron-secret is for calling by hand.
export function isCronRequest(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get('authorization') === `Bearer ${secret}`
    || request.headers.get('x-cron-secret') === secret;
}
