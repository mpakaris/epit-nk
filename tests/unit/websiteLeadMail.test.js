import { describe, it, expect } from 'vitest';
import { websiteLeadMail } from '@/lib/websiteLeadMail';

describe('website enquiry mail', () => {
  it('escapes what the visitor typed and keeps the subject on one line', () => {
    const mail = websiteLeadMail({ name: 'A\r\nBcc: x@y.hu', message: '<a href="https://evil">click</a>' });
    expect(mail.html).not.toContain('<a href="https://evil">');
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
  it('replies to the visitor only when the address is one', () => {
    expect(websiteLeadMail({ name: 'A', email: 'a@b.hu' }).replyTo).toBe('a@b.hu');
    expect(websiteLeadMail({ name: 'A', email: 'nonsense' }).replyTo).toBeUndefined();
  });
});
