// One password rule for changing it on desktop and phone (same as sign-up). Returns a translation
// key in the `profile` namespace, or null when the pair is fine.
export function passwordProblem(password, repeat) {
  if (password.length < 8) return 'passwordTooShort';
  if (!/[A-Z]/.test(password)) return 'passwordNeedsUpper';
  if (!/[0-9]/.test(password)) return 'passwordNeedsNumber';
  if (!/[^A-Za-z0-9]/.test(password)) return 'passwordNeedsSpecial';
  if (password !== repeat) return 'passwordMismatch';
  return null;
}

// The auth service answers in English.
export function passwordChangeFailure(error) {
  return /different from the old|same_password/i.test(`${error?.code || ''} ${error?.message || ''}`)
    ? 'passwordSameAsOld' : 'passwordChangeError';
}
