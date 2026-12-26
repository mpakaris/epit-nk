'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { BookOpen, Link2, Receipt, UserPlus } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import Modal, { AlertModal } from '@/components/Modal';
import NewClientModal from '@/components/NewClientModal';
import UpgradePrompt from '@/components/UpgradePrompt';
import { invoiceTargets, matchesProject } from '@/lib/invoiceProjects';
import { LIMIT } from '@/lib/textLimits';

// Dashboard shortcuts: pre-check, diary entry, invoice, client (desktop)
export default function QuickActions() {
  const t = useTranslations('mobilePods');
  const router = useRouter();
  const { projects = [], clients = [], collectives = [], activeCollectiveId, isDemoMode } = useApp();
  const preCheck = useFeatureGate('pre_check');
  const create = useFeatureGate('document_create');
  const [picking, setPicking] = useState(null); // 'invoice' | 'diary'
  const [query, setQuery] = useState('');
  const [alert, setAlert] = useState(null);
  const [upgrade, setUpgrade] = useState(null); // 'basic' | 'premium'
  const [newClient, setNewClient] = useState(false);

  const navPrefix = isDemoMode ? '/demo' : '';
  const col = collectives.find(c => c.collective_id === activeCollectiveId);
  const targets = invoiceTargets(projects, { collectives, tier: create.effectiveTier });

  const openProject = (project, target) => {
    setPicking(null);
    router.push(`${navPrefix}/projektek/${project.id}?sheet=${target}`);
  };

  const pickProject = (target) => {
    if (col?.status === 'not_activated') { setAlert({ title: t('activationRequiredCreate'), message: t('activationRequiredCreateMsg') }); return; }
    if (targets.length === 0) { setAlert({ title: t('noActiveProjectsCreate'), message: t('noActiveProjectsCreateMsg') }); return; }
    if (targets.length === 1) { openProject(targets[0], target); return; }
    setQuery('');
    setPicking(target);
  };

  // Role first, then tier: a contributor cannot create documents or pre-checks
  const gated = (gate, run) => () => {
    if (col && col.role !== 'owner') { setAlert({ title: t('contributorCannotCreate'), message: t('contributorCannotCreateMsg') }); return; }
    if (!gate.allowed) { setUpgrade(gate.upgradeTarget); return; }
    run();
  };

  const actions = [
    ...(!isDemoMode ? [{ key: 'precheck', icon: Link2, label: t('pipeline.step.precheck'), onClick: gated(preCheck, () => router.push('/elozetesek/uj')) }] : []),
    { key: 'diary', icon: BookOpen, label: t('newDiary'), onClick: () => pickProject('diary') },
    { key: 'invoice', icon: Receipt, label: t('snapInvoice'), onClick: () => pickProject('invoice') },
    ...(!isDemoMode ? [{ key: 'client', icon: UserPlus, label: t('newClient'), onClick: gated(create, () => setNewClient(true)) }] : []),
  ];

  const clientName = (p) => clients.find(c => c.id === p.client_id)?.name || '';
  const found = targets.filter(p => matchesProject(p, clientName(p), query));

  return (
    <>
      <div style={{ display: 'flex', gap: 10 }}>
        {actions.map(({ key, icon: Icon, label, onClick }) => (
          <button key={key} type="button" className="dk-btn dk-btn-l" style={{ flex: 1, justifyContent: 'center', height: 48 }} onClick={onClick}>
            <Icon size={18} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <Modal isOpen={!!picking} onClose={() => setPicking(null)} title={t('projectPickerTitle')} maxWidth="480px">
        <input maxLength={LIMIT.search} type="search" className="dk-input" autoFocus value={query}
          onChange={e => setQuery(e.target.value)} placeholder={t('pipeline.search')} aria-label={t('pipeline.search')}
          style={{ width: '100%', marginBottom: 12 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '50vh', overflowY: 'auto' }}>
          {found.map(p => (
            <button key={p.id} type="button" className="dk-note" onClick={() => openProject(p, picking)}>
              <b>{p.name}</b>
              {clientName(p) && <span className="dk-m">{clientName(p)}</span>}
            </button>
          ))}
        </div>
      </Modal>

      <NewClientModal isOpen={newClient} onClose={() => setNewClient(false)} />
      <AlertModal isOpen={!!alert} onClose={() => setAlert(null)} title={alert?.title} message={alert?.message} variant="warning" />
      <UpgradePrompt target={upgrade || 'premium'} isOpen={!!upgrade} onClose={() => setUpgrade(null)} />
    </>
  );
}
