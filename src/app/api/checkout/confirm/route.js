import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { confirmCheckout } from '@/lib/checkoutConfirm';
import { globalRateLimit } from '@/lib/rateLimitGlobal';

// Polled while the payment window is open. See lib/checkoutConfirm.js.
export async function POST(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { allowed } = await globalRateLimit(`checkout-confirm:${user.id}`, { limit: 30, windowSec: 60 });
  if (!allowed) return NextResponse.json({ pending: true }, { status: 429 });

  const { checkoutId } = await request.json().catch(() => ({}));
  if (typeof checkoutId !== 'string' || !/^ch_[A-Za-z0-9]+$/.test(checkoutId)) {
    return NextResponse.json({ error: 'checkoutId required' }, { status: 400 });
  }

  const { status, body } = await confirmCheckout(createAdminClient(), { checkoutId, user });
  return NextResponse.json(body, { status });
}
