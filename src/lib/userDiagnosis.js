import { getEffectiveTier } from './featureGates';

/** What is wrong with an account. `fix` names the repair the console offers. */
export function diagnoseUser({ profile, account, locked = 0, missingSeeds = [], activeCollectiveIds = [], subscriptions = [] }) {
  const found = [];
  const add = (id, title, detail, fix = null, level = 'problem') => found.push({ id, title, detail, fix, level });
  const tier = getEffectiveTier(profile);

  if (!account) add('no-account', 'No sign-in account', 'The profile exists but nobody can sign in with it.', 'auth');
  else if (profile.email && account.email?.toLowerCase() !== profile.email.toLowerCase())
    add('email-mismatch', 'Email addresses differ', `Sign-in: ${account.email}. Profile: ${profile.email}. Repair sets the sign-in address to the profile one.`, 'auth');
  else if (!account.email_confirmed_at)
    add('unconfirmed', 'Email not confirmed', 'The user has not clicked the confirmation link.', null, 'info');

  if (locked > 0 && tier !== 'free')
    add('locked', `${locked} documents locked`, `The plan is ${tier}, so they should be open.`, 'unlock');
  if (tier === 'free' && missingSeeds.length)
    add('seeds', 'Starter documents missing', `No starter ${missingSeeds.join(', ')}. A Free user can edit nothing there.`, 'seed');
  if (profile.active_collective_id && !activeCollectiveIds.includes(profile.active_collective_id))
    add('workspace', 'Stuck in a team they are not in', 'The selected workspace is not an active membership.', 'workspace');

  const paid = subscriptions.some(s => ['active', 'trialing', 'scheduled_cancel'].includes(s.status));
  if (profile.subscription_tier === 'premium' && !paid)
    add('no-subscription', 'Premium without a subscription', 'No active subscription is on record.', null, 'info');
  if (profile.scheduled_deletion_at)
    add('deletion', 'Deletion requested', `Due ${profile.scheduled_deletion_at.slice(0, 10)}.`, null, 'info');
  return found;
}
