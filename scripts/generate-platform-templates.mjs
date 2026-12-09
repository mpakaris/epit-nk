/**
 * generate-platform-templates — regenerate all platform templates via AI pipeline
 *
 * - Runs L1 structure generation (HU) for each spec
 * - Translates all entry names to EN + DE in one batch call per template
 * - All prices set to null (users fill their own rates)
 * - Outputs: supabase/migrations/176_platform_templates_v2.sql
 *
 * Usage:
 *   node scripts/generate-platform-templates.mjs
 *   node scripts/generate-platform-templates.mjs --dry-run   # list specs only
 */

import { writeFileSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dir = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const raw = readFileSync(resolve(__dir, '../.env.local'), 'utf8');
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      process.env[k] ??= v;
    }
  } catch {}
}
loadEnv();

const OPENAI_KEY = process.env.OPEN_AI_OCR_KEY;
const DRY_RUN  = process.argv.includes('--dry-run');
// --from N  skip the first N templates (resume after a hang)
const FROM_ARG = process.argv.find(a => a.startsWith('--from='));
const FROM_IDX = FROM_ARG ? Math.max(0, parseInt(FROM_ARG.split('=')[1]) - 1) : 0;

// ── Template specs ────────────────────────────────────────────────────────────

const SECTION_STRUCTURE = `
Exactly 6 sections in this order:
1. bontas           – Demolition / removal of existing materials only. Skip if none.
2. terulet_elokezes – Site protection: covers, logistics (1–2 entries max)
3. aljzat_elokezes  – ALL substrate prep: sanding, priming, waterproofing, levelling
4. fo_munka         – THE MAIN TRADE ACTIVITY (largest section)
5. takaritas        – Waste removal, cleaning after work
6. befejezas        – Handover, inspection, touch-ups, documentation ONLY
`.trim();

const TRADE_I18N = {
  'burkoló':        { hu: 'Burkoló',          en: 'Tiler / Flooring',    de: 'Bodenleger / Fliesenleger' },
  'festő':          { hu: 'Festő',            en: 'Painter',             de: 'Maler' },
  'gipszkartonos':  { hu: 'Gipszkartonos',    en: 'Drywall',             de: 'Trockenbauer' },
  'kőműves':        { hu: 'Kőműves',          en: 'Mason / Plasterer',   de: 'Maurer / Putzer' },
  'vízszerelő':     { hu: 'Vízszerelő',       en: 'Plumber',             de: 'Installateur' },
  'fűtésszerelő':   { hu: 'Fűtésszerelő',     en: 'Heating Engineer',    de: 'Heizungsbauer' },
  'gázszerelő':     { hu: 'Gázszerelő',       en: 'Gas Engineer',        de: 'Gasinstallateur' },
  'parkettás':      { hu: 'Parkettás',        en: 'Floor Finisher',      de: 'Parkettschleifer' },
  'villanyszerelő': { hu: 'Villanyszerelő',   en: 'Electrician',         de: 'Elektriker' },
  'ács':            { hu: 'Ács / Asztalos',   en: 'Carpenter / Joiner',  de: 'Zimmermann / Schreiner' },
  'általános':      { hu: 'Általános',        en: 'General',             de: 'Allgemein' },
};

const SPECS = [
  // ── Burkoló (Tiler / Flooring) ──────────────────────────────────────────────
  { sort:  1, trade: 'burkoló', name: 'Fürdőszoba csempézés – padló + fal',
    desc: 'Fürdőszoba teljes csempézése padló és fal, nedves helyiség teljes vízszigetelési réteggel, meglévő csempe eltávolításával' },
  { sort:  2, trade: 'burkoló', name: 'Falicsempézés – konyha / fürdő',
    desc: 'Falicsempézés konyhai vagy fürdőszobai falfelületekre, alapozással és fugázással' },
  { sort:  3, trade: 'burkoló', name: 'Terasz / erkély burkolás – kültéri',
    desc: 'Kültéri terasz vagy erkély burkolása fagyálló csempével, vízszigetelő réteggel és kültéri fugával' },
  { sort:  4, trade: 'burkoló', name: 'Zuhanyzó kőburkolat',
    desc: 'Zuhanyzó falainak és padlójának burkolása természetes kővel vagy mozaikkal, teljes vízszigetelés, szifon beépítés' },
  { sort:  5, trade: 'burkoló', name: 'Laminált padló fektetése',
    desc: 'Laminált padló fektetése kattintós rendszerrel, alátét lemezzel, lábléc és küszöb beépítéssel' },
  { sort:  6, trade: 'burkoló', name: 'Vinyl / SPC padló fektetése',
    desc: 'Kattintós vinyl vagy SPC padló fektetése alátéttel, lábléc és nyíláskeretek lezárása' },
  { sort:  7, trade: 'burkoló', name: 'Parketta fektetése',
    desc: 'Ipari parketta ragasztásos fektetése aljzategyengetés után, csiszolás, lakkozás vagy olajozás' },
  { sort:  8, trade: 'burkoló', name: 'Padlófűtés aljzat + burkolat',
    desc: 'Elektromos vagy vizes padlófűtés beépítése, esztrich öntése, majd csempe vagy burkolat fektetése fűtőszálas aljzatra' },
  { sort:  9, trade: 'burkoló', name: 'Vízszigetelés – nedves helyiség',
    desc: 'Fürdőszoba vagy nedves helyiség teljes vízszigetelése folyékony fóliával, szükség esetén szövetágyazással, átadás nélkül burkolat' },
  { sort: 10, trade: 'burkoló', name: 'Lábazatburkolás – külső / belső',
    desc: 'Épület lábazatának burkolása klinker téglával vagy kőlappal, alapozás és fugázás' },
  { sort: 11, trade: 'burkoló', name: 'Térkő lerakás',
    desc: 'Térkő vagy kockakő lerakása homok-cementes ágyba, szegélykő beépítés, fúgatöltés' },

  // ── Festő (Painter) ─────────────────────────────────────────────────────────
  { sort: 12, trade: 'festő', name: 'Belső falak festése',
    desc: 'Belső falfelületek kétszeri festése, glettelés, alapozás, repedések javítása' },
  { sort: 13, trade: 'festő', name: 'Mennyezet festése',
    desc: 'Belső mennyezet festése, alapozással és gletteléssel, esetleges repedések javításával' },
  { sort: 14, trade: 'festő', name: 'Teljes szoba felújítás – glett + festés',
    desc: 'Szoba teljes belső felújítása: teljes glettelés, csiszolás, alapozás, kétszeri festés falakon és mennyezeten' },
  { sort: 15, trade: 'festő', name: 'Homlokzat festés – kültéri',
    desc: 'Épület homlokzatának kültéri festése, felület előkészítés, alapozás, hő- és időjárásálló kültéri festék' },
  { sort: 16, trade: 'festő', name: 'Lépcsőházi festés',
    desc: 'Lépcsőházi falak és mennyezet festése, létra és állványozás figyelembevételével, korlát és lépcsőfokok védelme' },
  { sort: 17, trade: 'festő', name: 'Dekorációs festés – mintás / texturált',
    desc: 'Strukturált vagy mintás dekorációs fal kialakítása, alapfestés + texturált fedőréteg felhordása' },

  // ── Gipszkartonos (Drywall) ──────────────────────────────────────────────────
  { sort: 18, trade: 'gipszkartonos', name: 'Gipszkarton válaszfal',
    desc: 'Gipszkarton válaszfal építése acél profilokra, kétoldali gipszkarton burkolás, szalakolás és simítás' },
  { sort: 19, trade: 'gipszkartonos', name: 'Gipszkarton álmennyezet',
    desc: 'Gipszkarton álmennyezet kialakítása, CD/UD profilok, egyenes vagy szintkülönbséges megoldás' },
  { sort: 20, trade: 'gipszkartonos', name: 'Válaszfal hangszigeteléssel',
    desc: 'Hangszigetelt gipszkarton válaszfal, kőzetgyapot töltet, kétszeres gipszkarton réteggel' },
  { sort: 21, trade: 'gipszkartonos', name: 'Fürdőszobai gipszkarton – nedves helyiség',
    desc: 'Nedves helyiségbe alkalmas impregált gipszkarton szerkezet, vízálló ragasztóval, burkolatra kész felület' },
  { sort: 22, trade: 'gipszkartonos', name: 'Gipszkarton burkolat meglévő falra',
    desc: 'Meglévő fal gipszkartonos borítása hőszigetelő réteggel vagy egyengetési célból' },

  // ── Kőműves / Vakoló (Mason / Plasterer) ────────────────────────────────────
  { sort: 23, trade: 'kőműves', name: 'Gépvakolás – belső fal',
    desc: 'Belső falak gépi gipszvakolása, alapozás, gépvakolat felhordás és simítás' },
  { sort: 24, trade: 'kőműves', name: 'Kézi vakolás – belső fal',
    desc: 'Kézi durvaés simítóvakolat felhordás belső falfelületekre, alapozással' },
  { sort: 25, trade: 'kőműves', name: 'Glettelés – simító réteg',
    desc: 'Belső falak és mennyezet simítása gletteléssel, csiszolás és festésre kész felület kialakítása' },
  { sort: 26, trade: 'kőműves', name: 'Hőszigetelés – homlokzat EPS',
    desc: 'Épület homlokzatának ETICS hőszigetelése: grafitos EPS tábla ragasztás és dübel rögzítés (8db/m²); lábazati XPS szigetelés; üvegszálas dryvit háló + hálós élvédők; másodolás (alapvakolat 2. réteg); Baumit SiliconTop vagy egyenértékű nemesvakolat; nyílászárók spalettázása 2cm XPS-sel.' },
  { sort: 27, trade: 'kőműves', name: 'Falazás – válaszfal',
    desc: 'Belső válaszfal falazása kisblokkal vagy téglával, habarcsba rakás, felső lezárás' },
  { sort: 28, trade: 'kőműves', name: 'Esztrich / önterülő aljzat',
    desc: 'Száraz vagy folyékonyan terülő esztrich aljzat öntése belső helyiségbe, burkolatra kész sík felület' },

  // ── Vízszerelő (Plumber) ─────────────────────────────────────────────────────
  // Note: vízszerelő munkája 2 fázisban zajlik:
  //   1. Alapszerelés (burkolás ELŐTT): csövek, csatornák, nyomáspróba → aljzat_elokezes szekció
  //   2. Szerelvényezés (burkolás UTÁN): sarokszelepek, csaptelepek, berendezések → fo_munka szekció
  { sort: 29, trade: 'vízszerelő', name: 'Fürdőszoba vizes alapszerelés és szerelvényezés',
    desc: 'Fürdőszoba teljes vízszerelési munkája két fázisban. Alapszerelés (burkolás előtt): meglévő berendezések és csövek elbontása, munkaterület feltárása és vésések, vízkiállások kiépítése falban és padlóban (zuhany, kád, mosdó, WC, mosógép), csatornahálózat kiépítése, nyomáspróba. Szerelvényezés (burkolás után): sarokszelepek felrakása, csaptelepek szerelése, WC+tartály beszerelés, mosdó bekötés+szifon, zuhanykabin vagy kád beépítés+csaptelep, mosógép bekötés, bojler bekötés+beüzemelés, polcok+szekrények felrakása.' },
  { sort: 30, trade: 'vízszerelő', name: 'Vízhálózat teljes csere – alapszerelés',
    desc: 'Meglévő vízhálózat teljes cseréje: régi csőhálózat bontása, meglévő nyomvonalak feltárása; új PPR vagy PEX csőhálózat kiépítése minden kiálláshoz szakaszolásokkal; csatornák szükség szerinti cseréje; csövek szigetelése és rögzítése; nyomáspróba és vízvételi hely biztosítása a kőmuves munkák előtt; kerti csap kiépítése (ha szükséges). Majd szerelvényezés burkolás után: sarokszelepek, csaptelepek, bojler bekötés.' },
  { sort: 31, trade: 'vízszerelő', name: 'Víz- és csatornahálózat alapszerelés – ház / nyaraló',
    desc: 'Új vagy felújított ház teljes víz- és csatornahálózatának alapszerelése: vízóra aknától belső kiállásokig; csatorna lehelyezése minden vizes helyiségbe és a házon kívülre; csatorna rákötés emésztőbe vagy közcsatornára; vízhálózat kiépítése minden kiálláshoz; vésések, ásások, visszatemetés; hálózat nyomáspróbája és tesztelése; kerti csap kiépítése; vízóra akna megépítése (ha szükséges).' },
  { sort: 32, trade: 'vízszerelő', name: 'Konyhai víz + szifon',
    desc: 'Konyhapult alatti vizes elosztó kiépítése: sarokszelep felrakása, mosogató bekötése + szifon, keverőcsap felszerelése, mosogatógép csatlakozó kiépítése, vízóra áthelyezése (ha szükséges), csatlakozók szigetelése.' },

  // ── Villanyszerelő (Electrician) ─────────────────────────────────────────────
  { sort: 33, trade: 'villanyszerelő', name: 'Elektromos felújítás – szoba',
    desc: 'Szoba elektromos hálózatának teljes felújítása: kábelfektetés, dobozolás, kapcsolók, dugaljak, lámpacsatlakozás' },
  { sort: 34, trade: 'villanyszerelő', name: 'Villamos főtábla csere',
    desc: 'Régi biztosítéktábla cseréje modern érintésvédelmi megszakítókkal ellátott elosztóra' },
  { sort: 35, trade: 'villanyszerelő', name: 'Kültéri / kerti világítás',
    desc: 'Kültéri kábelfektetés, kertilámpa csatlakozó, mozgásérzékelő, kül téri aljzat kialakítása' },

  // ── Ács / Asztalos (Carpenter / Joiner) ─────────────────────────────────────
  { sort: 36, trade: 'ács', name: 'Ablakcsere (1 ablak)',
    desc: 'Régi ablak kibontása és új műanyag vagy fa ablak beépítése, keret rögzítés, habosítás, párkány kialakítása' },
  { sort: 37, trade: 'ács', name: 'Ajtócsere (1 ajtó)',
    desc: 'Meglévő beltéri ajtó cseréje, tok leszedés, új tokos ajtó beépítése, habosítás, párkány' },
  { sort: 38, trade: 'ács', name: 'Konyhabútor beépítés',
    desc: 'Konyhai bútorok összeszerelése és beépítése, pult rögzítés, mosogató és gépek beillesztése' },
  { sort: 39, trade: 'ács', name: 'Lépcsőkorlát beépítés / csere',
    desc: 'Lépcsőkorlát vagy kapaszkodó cseréje vagy új beépítése, rögzítés falba vagy lépcsőfokok oldalába' },

  // ── Általános / Komplex (General) ────────────────────────────────────────────
  { sort: 40, trade: 'általános', name: 'Teljes fürdőszoba felújítás',
    desc: 'Komplett fürdőszoba felújítás: bontás (csempék, csövek, berendezések), törmelék elszállítás, gipszkarton + vízszigetelés, csempézés, vízszerelési alapszerelés (csövek, csatornák, nyomáspróba), majd szerelvényezés burkolás után (WC, mosdó, zuhany/kád, bojler, csaptelepek)' },
  { sort: 41, trade: 'általános', name: 'Teljes konyha felújítás',
    desc: 'Konyha komplett felújítása: bontás + törmelék, faljavítások, glettelés + festés, padló csere, bútor beépítés, mosogató + csaptelep bekötés, mosogatógép csatlakozó, elektromos munkák' },
  { sort: 42, trade: 'általános', name: 'Szoba teljes bontás',
    desc: 'Szoba padló és falburkolat teljes bontása és elszállítása, törmelék kezelés, bontási munkák dokumentálása' },

  // ── Fűtésszerelő (Heating Engineer) — hiányzott, valódi ajánlatokból ────────
  // Minden fűtési munkában: kazán + fűtésosztó MINDIG együtt; kémény MINDIG kazán után;
  // rendszer feltöltés + légtelenítés MINDIG az utolsó lépés (befejezas szekció).
  { sort: 43, trade: 'fűtésszerelő', name: 'Fűtési rendszer korszerűsítés – komplett',
    desc: 'Komplett fűtési rendszer felújítása: régi kazán, radiátorok és csövek bontása (bontas); hálózat csöveinek előkészítése, nyomvonalak kialakítása fal mentén vagy falban (aljzat_elokezes); radiátorok nyomvonalának kialakítása + felszerelése + bekötése; kondenzációs kazán + fűtésosztó + iszapleválasztó felszerelése (fo_munka, mindig együtt); kazán kémény kivezetés; fűtési hálózat összekötése a kazánnal; rendszer feltöltése, légtelenítése és beindítása (befejezas).' },
  { sort: 44, trade: 'fűtésszerelő', name: 'Kondenzációs kazán csere',
    desc: 'Régi kazán leszerelésse és eltávolítása; kondenzációs gázkazán felszerelése + fűtésosztó + tágulási tartály + keringetőszivattyú + iszapleválasztó; kémény / füstgázcső kivezetés; kazán bekötése a fűtési és melegvíz hálózatra; HMV hálózat átépítése az új kiállásokhoz; rendszer feltöltése, légtelenítése, beindítása, beüzemelés.' },
  { sort: 45, trade: 'fűtésszerelő', name: 'Radiátor felszerelés + fűtésosztó',
    desc: 'Radiátorok nyomvonalának kialakítása (csövek falon kívül vagy falban); radiátorok felszerelése + bekötése fűtésosztóra; fűtésosztó + iszapleválasztó + zárók felszerelése; fűtési hálózat összekötése a meglévő kazánnal; rendszer feltöltése, légtelenítése, beindítása. Törölközőszárítós radiátor opcionálisan.' },
  { sort: 46, trade: 'fűtésszerelő', name: 'Bojler / melegvíztároló csere',
    desc: 'Régi bojler leszerelésse és eltávolítása; új melegvíztároló (bojler) felszerelése fali állványra vagy tartályra; bekötése a hideg- és melegvíz hálózatra flexi csövekkel; leeresztő szelep + biztonsági szelep; elektromos csatlakoztatás; HMV és HHV hálózat szükség szerinti kibővítése; beüzemelés és ellenőrzés.' },

  // ── Gázszerelő (Gas Engineer) — hiányzott ────────────────────────────────────
  { sort: 47, trade: 'gázszerelő', name: 'Gázhálózat kiépítés / felújítás',
    desc: 'Régi gázvezetékek bontása; új mérőhely + gázóra szekrény kiépítése; gázvezetékek lefektetése press-es technológiával (összeeépítés + nyomáspróba) minden fogyasztóig (tűzhely, kazán, bojler); elzárók felszerelése és fogyasztók rákötése; nyomáspróba + tömörségi próba; engedélyeztetésben segítségnyújtás (nem tartalmazza a gázszerelői beüzemelési díjat).' },

  // ── Parkettás (Floor Finisher) — hiányzott ───────────────────────────────────
  { sort: 48, trade: 'parkettás', name: 'Parketta csiszolás + lakkozás',
    desc: 'Meglévő parketta teljes felújítása: parketta erősítő gyantázás szükség esetén; teljes felület csiszolása durva → finom sorrendben; szükség szerinti pótlás és repedések tömítése; négyszeri lakkozás PU lakkal (pl. Adesiv ICE 2K Selyem); szegélyléc felrakása ragasztóval (tölgy hagyományos vagy állított szegélyléc); szegélyszükséglet felmérés és anyagszámítás.' },

  // ── Kőműves – új sablonok ────────────────────────────────────────────────────
  { sort: 49, trade: 'kőműves', name: 'Terasz / járda / lépcső betonozás',
    desc: 'Kültéri betonmunkák: tereprendezés + kitűzések; alap kiásása géppel + visszatemetés; összefüggő zsaluzat készítése (lépcsőkkel); sóderfeltöltés és tömörítés; vasbeton háló kiépítése; betonozás terasz + járda (kb. 7500 Ft/m²/0,1m vastagság); lépcsők betonozása; fagy elleni Kalcit adalék keveréskor.' },
  { sort: 50, trade: 'kőműves', name: 'Kerítés építés',
    desc: 'Kerítés kiépítése: tereprendezés + oszlophelyek kimérése; akácfa vagy betonoszlopok lefúrása (földfúrógéppel) és beállítása; feszítőhuzal rögzítés; drótháló (200cm magas) vagy léckerítés felrakása; kiskapu: zártszelvény keret elkészítése, kapupánt + zár beépítése; oszlopok bitumenes talpkezelése.' },
];

// ── AI helpers ────────────────────────────────────────────────────────────────

async function gpt(messages, maxTokens = 1200, temperature = 0.2) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-4o-mini', messages, max_tokens: maxTokens, temperature,
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) throw new Error(`GPT error ${res.status}: ${await res.text()}`);
  return JSON.parse((await res.json()).choices[0].message.content);
}

async function generateTemplate(spec) {
  const result = await gpt([{
    role: 'user',
    content: `You are a construction cost estimator for Hungarian contractors.
Generate a platform quote template. ALL prices must be NULL — this is a structural guide only.
LANGUAGE: All entry names in Hungarian.

${SECTION_STRUCTURE}

ENTRY FIELDS:
- name: short Hungarian term
- entry_type: "labour" | "material" | "other"
- unit: "m²" | "fm" | "db" | "kg" | "l" | "m3" | "h" etc.
- qty_rate: typical quantity per reference unit (number)
- suggested_price_huf: null (always null for platform templates)

SECTION ROUTING — STRICT:
- fo_munka: main trade activity — ALWAYS the largest section
- aljzat_elokezes: substrate prep (sanding, priming, waterproofing, levelling)
- befejezas: ONLY handover, documentation, inspection — NOT actual trade work
- NO tools, NO equipment, NO machinery

MATERIAL + LABOUR RULE:
Every material MUST have its own paired labour entry in the SAME section.
Example: "Csemperagasztó" [material] + "Ragasztó felhordása" [labour]

Work type: ${spec.trade}
Description: ${spec.desc}

Return ONLY valid JSON:
{
  "sections": {
    "bontas": [],
    "terulet_elokezes": [],
    "aljzat_elokezes": [],
    "fo_munka": [],
    "takaritas": [],
    "befejezas": []
  }
}`,
  }], 1400, 0.15);

  // Normalize
  const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
  if (!result.sections) result.sections = {};
  for (const k of SK) {
    if (!Array.isArray(result.sections[k])) result.sections[k] = [];
    // Force all prices to null
    result.sections[k] = result.sections[k].map(e => ({ ...e, suggested_price_huf: null }));
  }
  return result.sections;
}

async function translateEntries(templateName, sections) {
  const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
  const allNames = SK.flatMap(k => sections[k].map(e => e.name));
  if (!allNames.length) return { nameEn: templateName, nameDe: templateName, translations: {} };

  const result = await gpt([{
    role: 'user',
    content: `Translate these Hungarian construction terms to English and German.
Also translate the template name.
Return ONLY JSON:
{
  "template_name_en": "...",
  "template_name_de": "...",
  "entries": { "hu_name": { "en": "...", "de": "..." } }
}

Template name (HU): ${templateName}
Entry names: ${JSON.stringify(allNames)}`,
  }], 800, 0.1);

  return {
    nameEn: result.template_name_en ?? templateName,
    nameDe: result.template_name_de ?? templateName,
    translations: result.entries ?? {},
  };
}

// ── SQL builder ───────────────────────────────────────────────────────────────

function esc(s) {
  return s == null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`;
}

function buildSQL(spec, sections, trans, tradeI18n, varName) {
  const SK = ['bontas','terulet_elokezes','aljzat_elokezes','fo_munka','takaritas','befejezas'];
  const tradeI18nJson = JSON.stringify(tradeI18n).replace(/'/g, "''");
  const nameI18n = JSON.stringify({ hu: spec.name, en: trans.nameEn, de: trans.nameDe }).replace(/'/g, "''");

  const lines = [
    `  INSERT INTO templates (is_platform, trade, trade_i18n, name, name_i18n, description, section_names, sort_order)`,
    `    VALUES (true, ${esc(spec.trade)}, '${tradeI18nJson}'::jsonb, ${esc(spec.name)}, '${nameI18n}'::jsonb, ${esc(spec.desc)}, NULL, ${spec.sort})`,
    `    RETURNING id INTO ${varName};`,
  ];

  const allEntries = SK.flatMap((k, si) =>
    sections[k].map((entry, ei) => {
      const t = trans.translations[entry.name];
      const nameI18n = t
        ? JSON.stringify({ hu: entry.name, en: t.en ?? entry.name, de: t.de ?? entry.name }).replace(/'/g, "''")
        : JSON.stringify({ hu: entry.name, en: entry.name, de: entry.name }).replace(/'/g, "''");
      const entryType = entry.entry_type === 'labor' ? 'labour' : (entry.entry_type || 'other');
      return `    (${varName}, ${si * 100 + ei + 1}, ${esc(entry.name)}, '${nameI18n}'::jsonb, `
        + `${esc(entryType)}, ${esc(entry.unit || '')}, 'fixed', ${entry.qty_rate ?? 1}, NULL, ${esc(k)})`;
    })
  );

  if (allEntries.length) {
    lines.push(`  INSERT INTO template_entries`);
    lines.push(`    (template_id, sort_order, name, name_i18n, entry_type, unit, qty_formula, qty_rate, suggested_price_huf, section)`);
    lines.push(`    VALUES`);
    lines.push(allEntries.join(',\n') + ';');
  }

  return lines.join('\n');
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  if (DRY_RUN) {
    console.log(`\n${SPECS.length} templates to generate:\n`);
    for (const s of SPECS) console.log(`  [${s.trade}] ${s.name}`);
    return;
  }

  if (!OPENAI_KEY) { console.error('OPEN_AI_OCR_KEY not set'); process.exit(1); }

  const sqlBlocks = [];
  let ok = 0, fail = 0;

  for (let i = 0; i < SPECS.length; i++) {
    const spec = SPECS[i];
    const varName = `t${String(i + 1).padStart(2, '0')}`;
    process.stdout.write(`[${i+1}/${SPECS.length}] ${spec.name} ... `);
    try {
      const sections = await generateTemplate(spec);
      const tradeI18n = TRADE_I18N[spec.trade] ?? { hu: spec.trade, en: spec.trade, de: spec.trade };
      const trans = await translateEntries(spec.name, sections);
      sqlBlocks.push(buildSQL(spec, sections, trans, tradeI18n, varName));
      const total = Object.values(sections).reduce((s, a) => s + a.length, 0);
      console.log(`✓ ${total} entries`);
      ok++;
    } catch (e) {
      console.log(`✗ ${e.message}`);
      fail++;
    }
    // Small delay to respect rate limits
    if (i < SPECS.length - 1) await new Promise(r => setTimeout(r, 800));
  }

  const sql = `-- Migration 176: Platform templates v2
-- Generated by scripts/generate-platform-templates.mjs
-- ${SPECS.length} templates covering ${[...new Set(SPECS.map(s => s.trade))].join(', ')}
--
-- Apply in Supabase SQL editor after reviewing.

BEGIN;

-- Remove existing platform templates
DELETE FROM template_entries WHERE template_id IN (SELECT id FROM templates WHERE is_platform = true);
DELETE FROM templates WHERE is_platform = true;

-- Insert new platform templates
DO $$
DECLARE
${SPECS.map((_, i) => `  t${String(i+1).padStart(2,'0')} UUID;`).join('\n')}
BEGIN

${sqlBlocks.join('\n\n')}

END $$;

COMMIT;
`;

  const outPath = resolve(__dir, '../supabase/migrations/176_platform_templates_v2.sql');
  writeFileSync(outPath, sql, 'utf8');
  console.log(`\n✓ ${ok} generated, ${fail} failed`);
  console.log(`→ ${outPath}`);
  if (fail > 0) console.log('  Review failed templates and re-run if needed.');
}

main().catch(e => { console.error(e); process.exit(1); });
