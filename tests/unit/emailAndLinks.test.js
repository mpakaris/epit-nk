import { describe, it, expect } from 'vitest';
import { getEmailContent, fillHtml, wrapEmail } from '../../src/lib/emailTemplates';
import { readdirSync, readFileSync } from 'node:fs';
import { portalLink } from '../../src/lib/portalLink';
import { config } from '../../src/proxy';

describe('email HTML', () => {
  it('escapes user text in the body, not the server\'s own blocks', () => {
    const html = fillHtml('<p>{{name}}</p>{{note_block}}', { name: '<a href="x">hi</a>', note_block: '<b>ok</b>' });
    expect(html).toBe('<p>&lt;a href=&quot;x&quot;&gt;hi&lt;/a&gt;</p><b>ok</b>');
  });
  it('escapes through getEmailContent', () => {
    const { bodyHtml } = getEmailContent('offer_sent', 'en', { client_name: '<img src=x>' });
    expect(bodyHtml).not.toContain('<img src=x>');
  });
  it('escapes the hidden preview line', () => {
    expect(wrapEmail('', '</div><a href="x">')).not.toContain('</div><a href="x">');
  });
  it('has a template for every name a route asks for', () => {
    const api = new URL('../../src/app/api/', import.meta.url);
    const ids = readdirSync(api, { recursive: true }).filter(f => f.endsWith('.js'))
      .flatMap(f => [...readFileSync(new URL(encodeURI(f), api), 'utf8').matchAll(/getEmailContent\('(\w+)'/g)].map(m => m[1]));
    expect(ids.length).toBeGreaterThan(8);
    for (const id of ids) for (const locale of ['hu', 'de', 'en']) expect(getEmailContent(id, locale, {})?.subject, `${id} ${locale}`).toBeTruthy();
  });
});

describe('portal link', () => {
  it('points at the portal with the client prefilled', () => {
    expect(portalLink('https://a.test', 'x+y@b.test')).toBe('https://a.test/portal?email=x%2By%40b.test');
    expect(portalLink('', null)).toBe('/portal');
  });
});

describe('proxy matcher', () => {
  const matches = path => new RegExp(`^${config.matcher[0]}$`).test(path);
  it('leaves static files alone', () => {
    for (const p of ['/manifest.webmanifest', '/hero.webp', '/vercel.svg', '/fonts/a.woff2']) expect(matches(p)).toBe(false);
  });
  it('still handles pages', () => {
    for (const p of ['/dashboard', '/ajanlatok/123', '/projektek']) expect(matches(p)).toBe(true);
  });
});
