'use client';

import { useContext, useState } from 'react';
import { OpenCreate } from '@/components/desktop/create/createContext';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { BookOpen, Calculator, CalendarPlus, ClipboardList, FileText, FolderOpen, LayoutTemplate, Plus, Ruler, User } from 'lucide-react';
import { PERSONAL_COLOR, podColor } from '@/lib/podColor';
import { useApp } from '@/context/AppContext';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import Modal, { AlertModal } from '@/components/Modal';
import NewClientModal from '@/components/NewClientModal';
import UpgradePrompt from '@/components/UpgradePrompt';
import UpgradeModal from '@/components/UpgradeModal';
import NewAppointmentModal from '@/components/NewAppointmentModal';
import CollectiveSubscriptionModal from '@/components/CollectiveSubscriptionModal';
import { invoiceTargets, matchesProject } from '@/lib/invoiceProjects';
import { LIMIT } from '@/lib/textLimits';

const ICONS = {
  precheck: ClipboardList, survey: Ruler, quote: FileText, project: FolderOpen, appointment: CalendarPlus,
  diary: BookOpen, invoice: Calculator, client: User, template: LayoutTemplate,
};

// The dashboard's single "New" button: everything the phone's "+" creates
export default function NewMenu({ onAppointmentSaved }) {
  const t = useTranslations('mobilePods');
  const tDash = useTranslations('dashboard');
  const router = useRouter();
  const openCreate = useContext(OpenCreate);
  const { projects = [], clients = [], collectives = [], activeCollectiveId, isDemoMode } = useApp();
  const preCheck = useFeatureGate('pre_check');
  const create = useFeatureGate('document_create');
  const [picking, setPicking] = useState(null); // 'invoice' | 'diary'
  const [query, setQuery] = useState('');
  const [alert, setAlert] = useState(null);
  const [upgrade, setUpgrade] = useState(null); // 'basic' | 'premium'
  const [newClient, setNewClient] = useState(false);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(null);       // document type over the plan's limit
  const [appointment, setAppointment] = useState(false);
  const [frozen, setFrozen] = useState(false);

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

  // Workspace role and state first, then the plan
  const blocked = () => {
    if (col && col.role !== 'owner') { setAlert({ title: t('contributorCannotCreate'), message: t('contributorCannotCreateMsg') }); return true; }
    if (col?.status === 'not_activated') { setAlert({ title: t('activationRequiredCreate'), message: t('activationRequiredCreateMsg') }); return true; }
    if (col?.status === 'frozen') { setFrozen(true); return true; }
    return false;
  };
  const go = (path) => router.push(`${navPrefix}${path}`);
  const document = (docType, path) => () => {
    if (blocked()) return;
    if (!create.allowed) { setLimit(docType); return; }
    openCreate(`${path}?ws=${activeCollectiveId || 'personal'}`);
  };
  const gated = (gate, run) => () => {
    if (blocked()) return;
    if (!gate.allowed) { setUpgrade(gate.upgradeTarget); return; }
    run();
  };

  const items = [
    { key: 'precheck', label: t('pipeline.step.precheck'), run: isDemoMode ? () => openCreate('/elozetesek/uj') : gated(preCheck, () => openCreate('/elozetesek/uj')) },
    { key: 'survey', label: t('pipeline.step.survey'), run: document('survey', '/felmeres/uj') },
    { key: 'quote', label: t('pipeline.step.quote'), run: document('quote', '/ajanlatok/uj') },
    { key: 'project', label: t('pipeline.step.project'), run: document('project', '/projektek/uj') },
    { key: 'appointment', label: t('createAppointment'), run: () => setAppointment(true) },
    { key: 'diary', label: t('newDiary'), run: () => pickProject('diary') },
    { key: 'invoice', label: t('snapInvoice'), run: () => pickProject('invoice') },
    // The demo has no client or template pages
    ...(!isDemoMode ? [
      { key: 'client', label: t('newClient'), run: gated(create, () => setNewClient(true)) },
      { key: 'template', label: t('newTemplate'), run: () => go('/sablonok') },
    ] : []),
  ];

  // As on the phone: the four that start a project, then the rest
  const groups = [
    { title: t('startNewProject'), items: items.slice(0, items.findIndex(i => i.key === 'appointment')) },
    { title: t('createOther'), items: items.slice(items.findIndex(i => i.key === 'appointment')) },
  ];
  const pod = col ? podColor(col.color_slot ?? col.collective_id) : PERSONAL_COLOR;

  const clientName = (p) => clients.find(c => c.id === p.client_id)?.name || '';
  const found = targets.filter(p => matchesProject(p, clientName(p), query));

  return (
    <>
      <button type="button" className="dk-btn dk-btn-dark dk-new-btn" style={{ '--pod': pod.bg, '--pod-fg': pod.fg }} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus size={20} aria-hidden="true" /> {tDash('newDocument')}
      </button>

      <Modal isOpen={open} onClose={() => setOpen(false)} maxWidth="480px" title={(
        <span className="dk-new-title">
          {t('createIn')}
          <span className="dk-new-pod" style={{ '--pod': pod.bg, '--pod-fg': pod.fg }}>{col?.name || t('personal')}</span>
        </span>
      )}>
        {groups.map(group => (
          <div key={group.title} className="dk-new-group">
            <h4>{group.title}</h4>
            <div className="dk-new-list">
              {group.items.map(({ key, label, run }) => {
                const Icon = ICONS[key];
                return (
                  <button key={key} type="button" className={`dk-new-item dk-new-${key}`} onClick={() => { setOpen(false); run(); }}>
                    <span className="dk-new-icon"><Icon size={20} aria-hidden="true" /></span>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </Modal>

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
      <NewAppointmentModal isOpen={appointment} onClose={() => { setAppointment(false); onAppointmentSaved?.(); }} />
      <UpgradeModal isOpen={!!limit} onClose={() => setLimit(null)} docType={limit} />
      <CollectiveSubscriptionModal isOpen={frozen} onClose={() => setFrozen(false)} isOwner={col?.role === 'owner'} />
      <AlertModal isOpen={!!alert} onClose={() => setAlert(null)} title={alert?.title} message={alert?.message} variant="warning" />
      <UpgradePrompt target={upgrade || 'premium'} isOpen={!!upgrade} onClose={() => setUpgrade(null)} />
    </>
  );
}
