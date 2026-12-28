import { createAdminClient } from '@/lib/supabase/admin';
import { globalRateLimit } from '@/lib/rateLimitGlobal';
import { getClientIp } from '@/lib/rateLimit';
import { logAudit } from '@/lib/audit';
import { generatePreCheckQuestions } from '@/lib/preCheckAi';
import { aiPromptBlock } from '@/lib/aiGate';
import { promptBlockedResponse, detectInjection, PromptBlockedError } from '@/lib/promptGuard';
import { PC_FIXED_QUESTIONS } from '@/lib/preCheckQuestions';
import { canOfferWebsitePreCheck, shortTitle, VISITOR_TEXT_MAX, FALLBACK_QUESTIONS } from '@/lib/websitePreCheck';

export const maxDuration = 60;

const refuse = (error, status) => Response.json({ error }, { status });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Public: the visitor who just sent an enquiry describes the job and gets the questionnaire.
export async function POST(request, { params }) {
  const { allowed } = await globalRateLimit(`site-precheck:${getClientIp(request)}`, { limit: 3, windowSec: 3600 });
  if (!allowed) return refuse('Túl sok kérés. Kérjük, próbáld újra később.', 429);

  const { slug } = await params;
  const body = await request.json().catch(() => null);
  const leadId = String(body?.leadId || '');
  const description = typeof body?.description === 'string' ? body.description.trim().slice(0, VISITOR_TEXT_MAX) : '';
  if (!UUID.test(leadId)) return refuse('Érvénytelen kérés', 400);
  if (description.length < 10) return refuse('Írj pár szót a munkáról.', 400);

  // Refused before anything is stored, so the visitor can rewrite it
  const injection = detectInjection(description);
  if (injection) {
    logAudit({ action: 'ai.prompt_blocked', targetType: 'ai', targetId: 'website_precheck', details: { reason: injection, excerpt: description.slice(0, 300) } });
    return promptBlockedResponse(new PromptBlockedError(injection));
  }

  const admin = createAdminClient();
  const { data: website } = await admin.from('user_websites')
    .select('id, user_id').eq('slug', slug).eq('status', 'published').maybeSingle();
  if (!website) return refuse('Nem található', 404);

  // Only an enquiry sent to this website, and only shortly after it was sent
  const { data: lead } = await admin.from('website_contact_leads')
    .select('id, name, email, phone')
    .eq('id', leadId).eq('website_id', website.id)
    .gte('created_at', new Date(Date.now() - 2 * 3600000).toISOString())
    .maybeSingle();
  if (!lead) return refuse('Nem található', 404);
  if (!(await canOfferWebsitePreCheck(admin, website.user_id))) return refuse('Ez most nem elérhető.', 403);

  const title = shortTitle(lead.name, description);
  // Stored before the AI is called: the unique enquiry id stops a second call for the same one
  const { data: preCheck, error } = await admin.from('pre_checks').insert({
    owner_id: website.user_id, collective_id: null, website_lead_id: lead.id, title,
    contact_name: lead.name, contact_email: lead.email, contact_phone: lead.phone,
    voice_notes: [{ id: 'note1', text: description }],
  }).select('id, token').single();
  if (error?.code === '23505') return refuse('Ehhez a megkereséshez már van Pre-Check.', 409);
  if (error) return refuse('Nem sikerült elindítani. Próbáld újra később.', 500);

  // Counts as one of the owner's monthly AI prompts; when they are used up the visitor gets the standard questions
  let questions = FALLBACK_QUESTIONS;
  try {
    if (!(await aiPromptBlock(website.user_id))) {
      const written = await generatePreCheckQuestions({ title: 'Megkeresés a weboldalról', text: description, userId: website.user_id, callType: 'website_precheck', fromVisitor: true });
      if (written.length) questions = written;
    }
  } catch (err) {
    const blocked = promptBlockedResponse(err);
    if (blocked) {
      await admin.from('pre_checks').update({ deleted_at: new Date().toISOString() }).eq('id', preCheck.id);
      return blocked;
    }
    logAudit({ entityId: website.user_id, userId: website.user_id, userName: 'system', action: 'Website pre-check AI failed', targetType: 'pre_check', targetId: preCheck.id, details: { error: err.message } });
  }

  const { error: saveError } = await admin.from('pre_checks')
    .update({ questions: [...questions, ...PC_FIXED_QUESTIONS] }).eq('id', preCheck.id);
  if (saveError) return refuse('Nem sikerült elindítani. Próbáld újra később.', 500);

  logAudit({ entityId: website.user_id, userId: website.user_id, userName: 'system', action: 'Website pre-check started', targetType: 'pre_check', targetId: preCheck.id, targetName: slug });
  return Response.json({ token: preCheck.token });
}
