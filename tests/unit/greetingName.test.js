import { describe, it, expect } from 'vitest';
import { greetingName } from '@/lib/greetingName';

describe('greeting in client mails', () => {
  it('never leaves the name empty', () => {
    expect(greetingName('', 'hu')).toBe('Ügyfelünk');
    expect(greetingName(undefined, 'xx')).toBe('Ügyfelünk');
    expect(greetingName('  ', 'en')).toBe('Customer');
    expect(greetingName('Kiss Béla', 'hu')).toBe('Kiss Béla');
  });
});
