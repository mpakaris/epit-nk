import { describe, it, expect } from 'vitest';
import { isEmail } from '@/lib/isEmail';

describe('client email check', () => {
  it('accepts a normal address, with surrounding spaces', () => expect(isEmail(' kovacs.j+x@pelda.hu ')).toBe(true));
  it.each(['not-an-address', 'kovacs@gmail', 'a b@c.hu', '@c.hu', '', null])('refuses %j', v => expect(isEmail(v)).toBe(false));
});
