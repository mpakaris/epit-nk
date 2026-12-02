/**
 * Template section taxonomy — shared across mobile UI, desktop UI, API, and AI prompts.
 *
 * Rules:
 *  - Always exactly 6 sections, always in this order
 *  - User can rename (stored in templates.section_names JSONB) but not delete
 *  - Empty sections are hidden in view/quote mode; shown in edit mode
 *  - section key is stored on template_entries.section
 */

export const TEMPLATE_SECTIONS = [
  { key: 'bontas',           labelKey: 'sectionBontas',          color: '#6B1A0A', fg: '#fff' },
  { key: 'terulet_elokezes', labelKey: 'sectionTeruletElokezes', color: '#44413B', fg: '#fff' },
  { key: 'aljzat_elokezes',  labelKey: 'sectionAljzatElokezes',  color: '#162850', fg: '#fff' },
  { key: 'fo_munka',         labelKey: 'sectionFoMunka',         color: '#0A2254', fg: '#fff' },
  { key: 'takaritas',        labelKey: 'sectionTakaritas',       color: '#0A3C14', fg: '#fff' },
  { key: 'befejezas',        labelKey: 'sectionBefejezas',       color: '#1E1E1E', fg: '#fff' },
];

export const SECTION_KEYS = TEMPLATE_SECTIONS.map(s => s.key);

export const SECTION_DEFAULTS = {
  bontas:            { hu: 'Bontás',                        en: 'Demolition',         de: 'Rückbau'              },
  terulet_elokezes:  { hu: 'Munkaterület előkészítése',     en: 'Site preparation',   de: 'Vorbereitung'         },
  aljzat_elokezes:   { hu: 'Aljzat előkészítése',           en: 'Substrate prep',     de: 'Untergrundvorbereitung'},
  fo_munka:          { hu: 'Fő munka',                      en: 'Main work',          de: 'Hauptarbeiten'        },
  takaritas:         { hu: 'Takarítás',                     en: 'Cleaning',           de: 'Reinigung'            },
  befejezas:         { hu: 'Befejező munkák',               en: 'Finishing',          de: 'Abschlussarbeiten'    },
};

/**
 * Resolve the display name for a section key on a given template.
 * Falls back to platform default in the given locale.
 */
export function getSectionName(template, key, locale = 'hu') {
  const custom = template?.section_names?.[key];
  if (custom) return custom;
  return SECTION_DEFAULTS[key]?.[locale] ?? SECTION_DEFAULTS[key]?.hu ?? key;
}

/**
 * Group an array of template entries by section, preserving TEMPLATE_SECTIONS order.
 * Returns an array of { section, name, entries[] } — empty sections included so the
 * UI can render them as empty pods in edit mode.
 */
export function groupEntriesBySections(entries = [], template = null, locale = 'hu') {
  const byKey = {};
  for (const entry of entries) {
    const k = entry.section || 'fo_munka';
    if (!byKey[k]) byKey[k] = [];
    byKey[k].push(entry);
  }

  return TEMPLATE_SECTIONS.map(({ key }) => ({
    key,
    name: getSectionName(template, key, locale),
    entries: (byKey[key] || []).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
  }));
}

/**
 * String used in AI prompts to describe the section structure.
 * Keeps AI output aligned with our taxonomy.
 */
export const AI_SECTION_PROMPT_HU = `
A sablon pontosan 6 szekciót tartalmaz, ebben a sorrendben:
1. bontas           – Bontás (lebontási, szétszedési munkák)
2. terulet_elokezes – Munkaterület előkészítése (védőfóliázás, elkerítés, szállítás)
3. aljzat_elokezes  – Aljzat előkészítése (tisztítás, alapozás, egyengetés)
4. fo_munka         – Fő munka (a szakma fő tevékenysége)
5. takaritas        – Takarítás (munkavégzés utáni takarítás, törmelék)
6. befejezas        – Befejező munkák (érintővédelem, átadás, dokumentálás)
Minden tételt a legmegfelelőbb szekcióba kell sorolni. Üres szekció megengedett.
`.trim();
