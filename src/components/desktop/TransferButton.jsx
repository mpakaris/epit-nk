'use client';

import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import UpgradeModal from '@/components/UpgradeModal';
import { useDocumentTransfer } from '@/hooks/useDocumentTransfer';

// Header button: transfer to a collective, or revoke the pending request. Renders nothing when neither applies.
export default function TransferButton({ documentType, doc }) {
  const [upgrade, setUpgrade] = useState(false);
  const { action, element } = useDocumentTransfer({ documentType, doc, onUpgrade: () => setUpgrade(true) });

  return (
    <>
      {action && (
        <button type="button" className="dk-btn dk-btn-g" onClick={action.run} style={{ flexShrink: 0 }}>
          <ArrowRightLeft size={18} aria-hidden="true" /> {action.label}
        </button>
      )}
      {element}
      {upgrade && <UpgradeModal isOpen onClose={() => setUpgrade(false)} docType={documentType} />}
    </>
  );
}
