import { createAdminClient } from '@/lib/supabase/admin';

const EXCLUDED_EMAILS = new Set([
  'mpakaris@gmail.com',
  'nikos.mpakaris@googlemail.com',
  'nikos.mpakaris@gmail.com',
  'nikos.mpakaris@mppm-consulting.com',
  'okosszaki1@gmail.com',
  'okosszaki2@gmail.com',
  'okosszaki3@gmail.com',
  'okosszaki4@gmail.com',
  ...(process.env.NEXT_PUBLIC_CLARITY_EXCLUDED_EMAILS || '')
    .split(',').map(e => e.trim()).filter(Boolean),
]);

// Convenience wrapper for server-side error logging
export async function logError({
  route       = null,
  userId      = null,
  userName    = '',
  errorMessage,
  statusCode  = 500,
  details     = null,
}) {
  return logAudit({
    entityId:   userId,
    userId,
    userName,
    action:     'Server Error',
    targetType: 'error',
    targetId:   route,
    targetName: String(errorMessage || '').substring(0, 120),
    details:    { route, status_code: statusCode, error: String(errorMessage || ''), ...(details || {}) },
  });
}

export async function logAudit({
  entityId    = null,
  userId      = null,
  userName    = '',
  action,
  targetType  = null,
  targetId    = null,
  targetName  = null,
  details     = null,
  request     = null,   // optional — pass the Next.js Request object to capture IP
}) {
  try {
    const admin = createAdminClient();

    // Skip logging for internal test accounts
    if (userId && EXCLUDED_EMAILS.size > 0) {
      const { data: p } = await admin.from('profiles').select('email').eq('id', userId).single();
      if (p?.email && EXCLUDED_EMAILS.has(p.email)) return;
    }

    const enrichedDetails = entityId
      ? { ...( details || {}), workspace_id: entityId }
      : (details || null);

    // Capture source IP when a request object is provided
    const ip = request
      ? (request.headers.get('cf-connecting-ip')
          || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
          || null)
      : null;

    await admin.from('audit_logs').insert([{
      user_id:     userId     || null,
      user_name:   userName   || '',
      action,
      target_type: targetType || null,
      target_id:   targetId   != null ? String(targetId) : null,
      target_name: targetName || null,
      details:     ip ? { ...(enrichedDetails || {}), source_ip: ip } : enrichedDetails,
    }]);
  } catch (err) {
    console.error('Audit log failed (non-fatal):', err.message);
  }
}
