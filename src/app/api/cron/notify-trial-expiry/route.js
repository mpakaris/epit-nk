import { isCronRequest } from '@/lib/cronAuth';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail }         from '@/lib/email';
import { getEmailContent, wrapEmail } from '@/lib/emailTemplates';
import { withFailureAlert } from '@/lib/alertOwner';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://okosszaki.hu';

// Days-before-expiry milestones we send a reminder for.
const MILESTONES = [7, 3, 1, 0];

// Map days → template key and in-app notification title.
const MILESTONE_META = {
  7: { templateKey: 'trial_expiry_7', notifTitleHu: 'Próbaidőszakod 7 nap múlva lejár' },
  3: { templateKey: 'trial_expiry_3', notifTitleHu: 'Próbaidőszakod 3 nap múlva lejár' },
  1: { templateKey: 'trial_expiry_1', notifTitleHu: 'Próbaidőszakod holnap lejár' },
  0: { templateKey: 'trial_expiry_0', notifTitleHu: 'Próbaidőszakod ma lejárt' },
};

// Called by Vercel Cron daily at 08:00 UTC.
// Sends trial-expiry reminders at 7, 3, 1 and 0 days before trial_ends_at.
async function notifyTrialExpiry(request) {
  if (!isCronRequest(request))
    return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const admin  = createAdminClient();
  const todayUtc = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'

  const results = [];
  let failed = 0;

  for (const days of MILESTONES) {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + days);
    const target = targetDate.toISOString().slice(0, 10);

    // Fetch trial users whose trial ends on this target date
    const { data: users, error } = await admin
      .from('profiles')
      .select('id, email, display_name, locale, trial_ends_at')
      .eq('subscription_tier', 'trial')
      .gte('trial_ends_at', `${target}T00:00:00.000Z`)
      .lt('trial_ends_at', `${target}T23:59:59.999Z`)
      .is('deleted_at', null);

    if (error) {
      failed++;
      results.push({ days, error: error.message });
      continue;
    }
    if (!users?.length) {
      results.push({ days, sent: 0 });
      continue;
    }

    const { templateKey, notifTitleHu } = MILESTONE_META[days];

    // Check which users already received this reminder (avoid duplicates on cron retries)
    const userIds = users.map(u => u.id);
    const { data: alreadySent } = await admin
      .from('email_logs')
      .select('user_id')
      .eq('template_key', templateKey)
      .in('user_id', userIds);

    const alreadySentSet = new Set((alreadySent || []).map(r => r.user_id));

    let sent = 0;
    for (const user of users) {
      if (alreadySentSet.has(user.id)) continue;

      const locale      = user.locale || 'hu';
      const upgradeUrl  = `${APP_URL}/elofizetes`;
      const trialEndsDate = new Date(user.trial_ends_at).toLocaleDateString('hu-HU', {
        year: 'numeric', month: 'long', day: 'numeric',
      });

      const content = getEmailContent(templateKey, locale, {
        display_name:    user.display_name || user.email,
        trial_ends_date: trialEndsDate,
        upgrade_url:     upgradeUrl,
      });
      if (!content) continue;

      // Send email (BCC + logging handled inside sendEmail)
      try {
        await sendEmail({
          to:          user.email,
          subject:     content.subject,
          html:        wrapEmail(content.bodyHtml, content.subject, locale),
          userId:      user.id,
          templateKey,
          locale,
          metadata:    { days_left: days, trial_ends_at: user.trial_ends_at },
        });
      } catch {
        failed++;
        // Logging already written by sendEmail on failure; continue to next user
        continue;
      }

      // Create in-app notification
      await admin.from('notifications').insert({
        user_id:     user.id,
        type:        days === 0 ? 'warning' : 'info',
        title:       notifTitleHu,
        body:        days === 0
          ? 'Válts Prémiumra a szerkesztési jogok visszaállításához.'
          : `Próbaidőszakod ${days === 1 ? 'holnap' : `${days} nap múlva`} lejár.`,
        link:        '/elofizetes',
        source_type: 'trial_expiry',
      });

      sent++;
    }

    results.push({ days, sent });
  }

  return Response.json({ ok: !failed, results, run_date: todayUtc }, { status: failed ? 500 : 200 });
}

export const GET = withFailureAlert('Cron: trial reminders', notifyTrialExpiry);
