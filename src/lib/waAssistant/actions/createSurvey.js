import { createAdminClient } from '@/lib/supabase/admin';
import { logAudit } from '@/lib/audit';
import { checkGate } from '@/lib/checkGate';
import { saveConversation, saveLastAction } from '../conversation';
import { saveClarification } from '../clarification';

// Surveys are standalone — no project link. Flow: Survey → Quote → Project.
export async function createSurvey({ waAccount, conversation, extracted, phoneNumber }) {
  const admin = createAdminClient();

  // Ask for title if not in message
  if (!extracted?.surveyTitle) {
    await saveClarification(phoneNumber, 'survey_title_needed', [], 'create_survey', {});
    return {
      reply: `Milyen nevű legyen a felmérés? (pl. "Fürdőszoba felmérés")`,
      needsClarification: false,
    };
  }

  const title = extracted.surveyTitle.trim();

  const { data: profile } = await admin.from('profiles')
    .select('role, is_subscription_premium, subscription_tier, trial_ends_at')
    .eq('id', waAccount.userId).maybeSingle();
  const gate = checkGate(profile, 'document_create', { inCollective: !!waAccount.collectiveId });
  if (!gate.allowed) return { reply: gate.error, needsClarification: false };

  const { data: survey, error } = await admin.from('surveys').insert({
    owner_id:      waAccount.userId || null,
    collective_id: waAccount.collectiveId || null,
    title,
    created_by:    waAccount.userId || null,
  }).select('id').single();

  if (error) {
    console.error('[wa createSurvey] insert error:', error.message);
    return { reply: 'Sajnos nem sikerült létrehozni a felmérést. Kérlek próbáld újra.', needsClarification: false };
  }

  await saveConversation(phoneNumber, { active_survey_id: survey.id });
  await saveLastAction(phoneNumber, 'survey', 'surveys', survey.id);

  await logAudit({
    userId:     waAccount.userId,
    userName:   waAccount.displayName,
    action:     'Felmérés létrehozva (WhatsApp)',
    targetType: 'survey',
    targetId:   survey.id,
    targetName: title,
    details:    { channel: 'whatsapp' },
  });

  const workspaceName = waAccount.collectiveId
    ? (waAccount.waAccount?.collective?.name || 'Kollektíva')
    : 'Személyes';

  await saveClarification(phoneNumber, 'doc_mode_choice', [
    { id: 'guided', name: 'Vezérelt — lépésről lépésre segítelek' },
    { id: 'free',   name: 'Szabad — te irányítasz' },
  ], null, { surveyId: survey.id, surveyTitle: title, workspaceName });

  return {
    reply: `✓ Felmérés létrehozva\n\nNév: *${title}*\nFiók: *${workspaceName}*\n\nÉszrevettem, hogy néhány információ hiányzik (szekciók, ügyfél, fotók).\nSzeretnéd, hogy végigvezesselek, vagy inkább szabad szöveggel folytatod?\n\n1. Vezérelt — lépésről lépésre segítelek\n2. Szabad — te irányítasz\n\n_Visszavonáshoz: vissza_`,
    needsClarification: false,
  };
}
