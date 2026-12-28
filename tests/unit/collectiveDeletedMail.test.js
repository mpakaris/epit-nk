import { describe, it, expect } from 'vitest';
import { getEmailContent } from '@/lib/emailTemplates';

describe('team deleted mail', () => {
  const vars = { collective_name: 'Csapat', owner_name: 'Anna' };
  it('does not say the documents were deleted when the owner kept them', () => {
    for (const locale of ['hu', 'de', 'en']) {
      const { bodyHtml } = getEmailContent('collective_deleted_moved', locale, vars);
      expect(bodyHtml).not.toMatch(/törlésre|gelöscht|removed/);
      expect(bodyHtml).toContain('Anna');
    }
    expect(getEmailContent('collective_deleted', 'hu', vars).bodyHtml).toMatch(/törlésre/);
  });
});
