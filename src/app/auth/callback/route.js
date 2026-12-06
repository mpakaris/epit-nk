import { createServerClient } from '@supabase/ssr';
import { createAdminClient } from '@/lib/supabase/admin';
import { NextResponse } from 'next/server';
import { logAudit } from '@/lib/audit';

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code      = searchParams.get('code');
  const next      = searchParams.get('next');
  const error     = searchParams.get('error');
  const errorCode = searchParams.get('error_code');

  // OAuth error — send it back to the originating page so the UI can show it
  if (error) {
    const base = next ? `${origin}/${next}` : `${origin}/`;
    const dest = `${base}?auth_error=${encodeURIComponent(errorCode || error)}`;
    return NextResponse.redirect(dest);
  }

  const destination = `${origin}/${next || (code ? 'dashboard' : '')}`;
  const response = NextResponse.redirect(destination);

  if (code) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() { return request.cookies.getAll(); },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const { data: { session } } = await supabase.auth.exchangeCodeForSession(code);

    if (session?.user) {
      const admin = createAdminClient();
      const { data: profile } = await admin
        .from('profiles')
        .select('display_name, active_collective_id')
        .eq('id', session.user.id)
        .maybeSingle();

      await logAudit({
        entityId:   profile?.active_collective_id || session.user.id,
        userId:     session.user.id,
        userName:   profile?.display_name || session.user.email,
        action:     'Login success',
        targetType: 'auth',
        targetName: 'OAuth',
        details:    { provider: 'oauth', is_new_user: !profile },
      });
    } else {
      await logAudit({
        action:     'Login failed',
        targetType: 'auth',
        targetName: 'OAuth',
        details:    { reason: 'Session exchange failed' },
      });
    }
  }

  return response;
}
