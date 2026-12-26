// What the public website of a non-Premium owner may show, and which fields its editor may write.

export const FREE_SECTION_TYPES = ['hero', 'about', 'services', 'contact'];
const EDITABLE = ['theme', 'trade_id', 'custom_trade', 'locale'];

/** Never user_id, is_premium, status or slug: those are not for the request body. */
export function editableWebsiteFields(body) {
  return Object.fromEntries(Object.entries(body || {}).filter(([key]) => EDITABLE.includes(key)));
}

export function freeWebsiteView(theme, sections) {
  return {
    theme: theme?.banners ? { ...theme, banners: theme.banners.slice(0, 1) } : theme,
    sections: sections
      .filter(s => FREE_SECTION_TYPES.includes(s.section_type))
      .map(s => {
        const content = { ...(s.content || {}) };
        if (s.section_type === 'services' && Array.isArray(content.items)) content.items = content.items.slice(0, 3);
        if (s.section_type === 'about') { delete content.photo_url; delete content.photo_r2_key; }
        if (s.section_type === 'contact') for (const k of ['phone', 'whatsapp', 'viber', 'tiktok', 'instagram']) delete content[k];
        return { ...s, content };
      }),
  };
}
