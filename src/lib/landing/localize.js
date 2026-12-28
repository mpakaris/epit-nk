import hu from './hu';
import de from './de';

export const DICTIONARIES = { hu, de };

// text that reads the same in every language
const SAME = /^(Pécs|Szeged|Győr|Kecskemét|Budapest|Sopron|okosszaki(\.hu)?|www\.okosszaki\.hu|hu|[\d.,]+ (EUR|€)|MPPM Consulting Kft\.|© \d{4} MPPM Consulting Kft\.|Magyar|Deutsch|English|Ft|AI|S|M|L|[a-z]|[\d\s .,:;·×+−–/%€$Ft≈()m²-]+|.*\.(pdf|docx|jpg)|[\w.]+@[\w.]+)$/;
const ATTRIBUTES = ['aria-label', 'alt', 'title', 'placeholder', 'data-type', 'data-say'];
const squash = (s) => s.replace(/\s+/g, ' ').trim();

export function createLocalizer(locale) {
  const dict = DICTIONARIES[locale];
  const missing = new Set();
  // screens cloned from a translated one are seen twice
  const translated = new Set(Object.values(dict?.words || {}).map(squash));

  const t = (text) => {
    if (!dict || !text) return text;
    if (Object.hasOwn(dict.words, text)) return dict.words[text];
    const key = squash(text);
    if (Object.hasOwn(dict.words, key)) return text.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + dict.words[key] + b);
    for (const [pattern, build] of dict.patterns) {
      const match = key.match(pattern);
      if (match) return text.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + build(match, t) + b);
    }
    if (/\p{L}/u.test(key) && !SAME.test(key) && !translated.has(key)) missing.add(key);
    return text;
  };

  /** Translates the text and the readable attributes of `el` and everything in it. */
  const localize = (el) => {
    if (!dict) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      // the dictated sentences are translated before they are split into words
      if (!squash(node.nodeValue) || node.parentElement.closest('.said')) continue;
      const next = t(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    el.querySelectorAll('*').forEach((node) => {
      for (const name of ATTRIBUTES) {
        if (node.hasAttribute(name)) node.setAttribute(name, t(node.getAttribute(name)));
      }
      // "3.5|48 000~7.3|● Accepted": only what follows each time is text
      if (node.dataset?.swap) {
        node.dataset.swap = node.dataset.swap.split('~').map((step) => {
          const [at, value] = step.split('|');
          return `${at}|${t(value)}`;
        }).join('~');
      }
    });
  };

  return { t, localize, missing };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
const decode = (s) => s.replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ENTITIES[name]);
const encode = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The same translation for a string of our own markup, where there is no document (server render). */
export function localizeHtml(html, locale) {
  if (!DICTIONARIES[locale]) return html;
  const { t } = createLocalizer(locale);
  let raw = false; // inside <style> or <script>
  return html.split(/(<[^>]*>)/).map((part, i) => {
    if (i % 2) {
      if (/^<\/?(style|script)\b/i.test(part)) raw = part[1] !== '/';
      return part;
    }
    if (raw || !squash(part)) return part;
    const text = decode(part);
    const next = t(text);
    return next === text ? part : encode(next);
  }).join('');
}
