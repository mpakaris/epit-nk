import { checkGate } from '@/lib/checkGate';

// Strangers trigger a paid AI call here, so each website gets a fixed number a day.
// Counted in the database (deleted ones too) and separate from the owner's own AI allowance.
export const WEBSITE_PRECHECKS_PER_DAY = 10;
// A visitor's description is background for the questions, so it is kept short
export const VISITOR_TEXT_MAX = 500;

// Cut at a word, for a card title
export const shortTitle = (name, description) => {
  const text = description.replace(/\s+/g, ' ');
  return `${name}: ${text.length <= 48 ? text : `${text.slice(0, 48).replace(/\s+\S*$/, '')}…`}`;
};

export async function canOfferWebsitePreCheck(admin, ownerId) {
  const { data: owner } = await admin.from('profiles')
    .select('role, subscription_tier, is_subscription_premium, trial_ends_at')
    .eq('id', ownerId).maybeSingle();
  if (!owner || !checkGate(owner, 'pre_check').allowed) return false;

  const { count, error } = await admin.from('pre_checks')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .not('website_lead_id', 'is', null)
    .gte('created_at', new Date(Date.now() - 86400000).toISOString());
  return !error && (count || 0) < WEBSITE_PRECHECKS_PER_DAY;
}

// Used when the AI cannot answer, so the visitor can still describe the job and add photos
export const FALLBACK_QUESTIONS = [
  { id: 'q_size', text: 'Mekkora területet vagy hány darabot érint a munka? (pl. 12 m², 3 ajtó)', answer_type: 'text' },
  { id: 'q_state', text: 'Milyen most a helyszín állapota? (pl. üres, régi burkolat, beázás)', answer_type: 'text' },
  { id: 'q_more', text: 'Van valami más, amit fontosnak tartasz megemlíteni?', answer_type: 'text' },
];
