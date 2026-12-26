/**
 * Who may use which template. Default templates: every tier. Own templates: Basic up to
 * BASIC_OWN_TEMPLATES, Premium without limit. AI suggestions count and apply only once approved.
 */
export const BASIC_OWN_TEMPLATES = 5;

export const isPendingSuggestion = template => template?.source === 'ai_generated';

/** The user's own templates a picker may offer. */
export const pickableTemplates = (userTemplates, canUseOwn) =>
  (canUseOwn ? (userTemplates || []).filter(t => !isPendingSuggestion(t)) : []);
