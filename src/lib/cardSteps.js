import { isProjectClosed } from '@/lib/projectGroups';

// The life cycle of a project card, lowest to highest.
export const STEP_ORDER = ['precheck', 'survey', 'quote', 'project', 'followUp'];

const LISTS = { precheck: 'prechecks', survey: 'surveys', quote: 'quotes', project: 'projects' };

// Every step after the furthest existing document gets a "+". Missing earlier steps stay empty.
export function addableSteps(group) {
  const docs = Object.values(LISTS).flatMap(list => group[list]);
  // Sample documents are grouped apart, and locked ones cannot be built on
  if (!docs.length || group.locked || docs.some(d => d.is_seed)) return [];

  if (group.closed) return ['followUp'];
  const furthest = Math.max(...STEP_ORDER.map((step, i) => (group[LISTS[step]]?.length ? i : -1)));
  return STEP_ORDER.slice(furthest + 1);
}

// The status shown under each step. The lists arrive sorted, so the first document speaks for the step.
export function stepStatuses({ prechecks, surveys, quotes, projects }) {
  const [precheck, survey, quote, project] = [prechecks[0], surveys[0], quotes[0], projects[0]];
  return {
    precheck: precheck && (precheck.status === 'submitted' ? 'answered' : 'waiting'),
    survey: survey && (survey.archived_at ? 'inactive' : survey.status === 'done' ? 'done' : 'open'),
    quote: quote && (quote.status || 'draft'),
    project: project && (isProjectClosed(project) ? 'closed' : project.status === 'paused' ? 'paused' : 'active'),
  };
}

const NEW_PAGE = { survey: '/felmeres/uj', quote: '/ajanlatok/uj', project: '/projektek/uj' };

// The new-document page behind a "+", with everything the card already knows filled in
export function newDocumentPath(step, { title, jobId, collectiveId, clientId, surveyId, quoteId, preCheckId }) {
  const params = new URLSearchParams({ from: 'card', title: title || '', ws: collectiveId || 'personal' });
  if (jobId) params.set('job', jobId);
  if (clientId) params.set('client', clientId);
  if (surveyId) params.set('survey', surveyId);
  if (quoteId && step === 'project') params.set('quote', quoteId);
  // The pre-check's answers fill in the new survey or offer
  if (preCheckId && step !== 'project') params.set('precheck', preCheckId);
  return `${NEW_PAGE[step]}?${params}`;
}
