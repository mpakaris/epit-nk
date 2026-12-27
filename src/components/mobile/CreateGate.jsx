'use client';

import UpgradeModal from '@/components/UpgradeModal';
import UpgradePrompt from '@/components/UpgradePrompt';

const DOC_BY_PATH = { '/felmeres/uj': 'survey', '/ajanlatok/uj': 'quote', '/projektek/uj': 'project' };

/** The upgrade prompt for a create button the plan does not cover. `path` is where it would have gone. */
export default function CreateGate({ path, onClose }) {
  if (!path) return null;
  if (path.includes('mode=precheck')) return <UpgradePrompt target="premium" isOpen onClose={onClose} />;
  return <UpgradeModal isOpen onClose={onClose} docType={DOC_BY_PATH[path.split('?')[0]]} />;
}
