import { describe, it, expect } from 'vitest';
import { passwordProblem, passwordChangeFailure } from '@/lib/passwordRules';

describe('password change rules', () => {
  it('refuses what sign-up refuses', () => {
    expect(passwordProblem('Ab1!', 'Ab1!')).toBe('passwordTooShort');
    expect(passwordProblem('Abcdefg1', 'Abcdefg1')).toBe('passwordNeedsSpecial');
    expect(passwordProblem('Abcdefg1!', 'Abcdefg1?')).toBe('passwordMismatch');
    expect(passwordProblem('Abcdefg1!', 'Abcdefg1!')).toBeNull();
  });
  it('never passes the service text on', () => {
    expect(passwordChangeFailure({ message: 'New password should be different from the old password.' })).toBe('passwordSameAsOld');
    expect(passwordChangeFailure({ message: 'Auth session missing!' })).toBe('passwordChangeError');
  });
});
