'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { newDocumentPath } from '@/lib/cardSteps';
import { patchJob } from '@/lib/jobClient';

/**
 * What a project card can do, shared by the mobile and desktop cards.
 * ws: { id, isPersonal, role, status, canCreate }
 * openNew(path): optional, opens the new-document form in place instead of changing page
 */
export default function useProjectCardActions(ws, onChanged, openNew) {
  const t = useTranslations('mobilePods');
  const { impersonating, isDemoMode, updateJob } = useApp();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [followUp, setFollowUp] = useState(null); // { clientId }
  const [picking, setPicking] = useState(null);   // { group, then }
  const [alert, setAlert] = useState({ open: false, message: '', type: 'error' });

  // Contributors cannot create or change, and a frozen or inactive collective takes no changes
  const canChange = !impersonating && ws.canCreate !== false && (ws.status || 'active') === 'active';
  // In a collective only its owner renames; owner and admin close and reopen
  const canRename = canChange && (ws.isPersonal || ws.role === 'owner');
  const canClose = canChange && (ws.isPersonal || ws.role === 'owner');

  // In a collective only the owner sets the client
  const canAssign = canChange && (ws.isPersonal || ws.role === 'owner');

  const add = (group, step) => {
    if (step === 'followUp') {
      // No client yet: choose one first, then carry on to the email
      if (!group.client && canAssign && group.jobId) setPicking({ group, then: 'followUp' });
      else setFollowUp({ clientId: group.client?.id });
      return;
    }
    const survey = group.surveys[0];
    const quote = group.quotes[0];
    const path = newDocumentPath(step, {
      title: group.title,
      jobId: group.jobId,
      collectiveId: ws.isPersonal ? null : ws.id,
      clientId: group.client?.id || quote?.client_id || survey?.client_id,
      surveyId: survey?.id,
      quoteId: quote?.id,
      preCheckId: group.prechecks[0]?.id,
    });
    if (openNew) openNew(path);
    else router.push(`${isDemoMode ? '/demo' : ''}${path}`);
  };

  const save = async (group, fields, failedKey) => {
    setSaving(true);
    try {
      await (updateJob || patchJob)(group, fields);
      onChanged?.();
      return true;
    } catch (err) {
      setAlert({ open: true, message: err.message || t(failedKey), type: 'error' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const rename = (group, title) => save(group, { title }, 'pipeline.renameFailed');

  const setClosed = async (group, closed) => {
    const ok = await save(group, { closed }, 'pipeline.closeFailed');
    // Closing a card does not stop the work: say so while a project is still open
    if (ok && closed && group.projects.some(p => p.status !== 'closed' && p.status !== 'expired' && !p.closed_at))
      setAlert({ open: true, message: t('pipeline.closedProjectOpen'), type: 'warning' });
  };

  const assignClient = async (client) => {
    const { group, then } = picking;
    // The sample card stands for several jobs; the demo keeps one
    for (const jobId of isDemoMode ? [group.jobId] : group.clientJobIds) {
      if (!(await save({ ...group, jobId }, { clientId: client.id }, 'pipeline.clientFailed'))) return;
    }
    setPicking(null);
    if (then === 'followUp') setFollowUp({ clientId: client.id });
  };

  return {
    canChange, canRename, canClose, canAssign, add, rename, setClosed, saving, alert, followUp,
    closeFollowUp: () => setFollowUp(null),
    picking, assignClient,
    pickClient: (group) => setPicking({ group }),
    closePicker: () => setPicking(null),
    clearAlert: () => setAlert(a => ({ ...a, open: false })),
  };
}
