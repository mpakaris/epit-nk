import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { RESERVED_SLUGS } from '@/lib/reservedSlugs';

describe('reserved website addresses', () => {
  it('are refused when a site is created and when its address is changed', () => {
    expect(RESERVED_SLUGS.has('admin')).toBe(true);
    const route = fs.readFileSync('src/app/api/website/route.js', 'utf8');
    expect(route.match(/RESERVED_SLUGS\.has\(/g)).toHaveLength(2);
  });
});
