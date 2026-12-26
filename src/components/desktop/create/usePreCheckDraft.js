'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useApp } from '@/context/AppContext';
import { PC_FIXED_QUESTIONS } from '@/lib/preCheckQuestions';
import { apiFetch } from '@/lib/apiFetch';

/** Describe the job → questions → saved pre-check. The demo uses the fixed questions and saves nothing. */
export function usePreCheckDraft(collectiveId) {
  const tc = useTranslations('common');
  const { isDemoMode } = useApp();
  const [title, setTitle] = useState('');
  const [contact, setContact] = useState({ contact_name: '', contact_email: '', contact_phone: '' });
  const [text, setText] = useState('');
  const [questions, setQuestions] = useState(null);
  const [preCheck, setPreCheck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const post = async (url, body) => {
    setBusy(true); setError('');
    try {
      const res = await apiFetch(url, { quiet: true, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || tc('genericError')); return null; }
      return data;
    } catch {
      setError(tc('genericError'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    if (isDemoMode) { setQuestions(PC_FIXED_QUESTIONS); return; }
    const data = await post('/api/pre-checks/generate-questions', { title: title.trim(), text: text.trim() });
    if (data) setQuestions([...(data.questions || []), ...PC_FIXED_QUESTIONS]);
  };

  const save = async () => {
    if (isDemoMode) { setPreCheck({ title: title.trim() }); return; }
    const data = await post('/api/pre-checks', {
      ...contact, title: title.trim(), collective_id: collectiveId || null,
      questions: questions.filter(q => q.text?.trim()), voice_notes: [{ id: 'note1', text: text.trim() }],
    });
    if (data) setPreCheck(data.pre_check);
  };

  return { title, setTitle, contact, setContact, text, setText, questions, setQuestions, preCheck, busy, error, setError, generate, save };
}
