import { describe, it, expect } from 'vitest';
import { kindOf, readableServerMessage } from '@/lib/errors';

describe('text longer than the database allows', () => {
  const body = { error: 'A szöveg túl hosszú (title: legfeljebb 300 karakter).' };
  it('is shown as written, even when a route answers 500', () => {
    expect(kindOf(500, body)).toBe('rejected');
    expect(readableServerMessage(500, body)).toBe(body.error);
  });
  it('does not let other server failures through', () => {
    expect(kindOf(500, { error: 'relation does not exist' })).toBe('server');
    expect(readableServerMessage(500, { error: 'relation does not exist' })).toBeNull();
  });
});
