/**
 * Shared rules for every AI work generator: labour only, few lines,
 * the user's templates first.
 */
export const WORK_TYPES = ['labour', 'transport', 'equipment', 'other'];
/** A safety ceiling only; the prompt asks for far fewer. */
export const MAX_LINES = 25;

export const workOnly = items => (items || []).filter(i => i?.entry_type !== 'material');

export const LABOUR_RULES = `CSAK MUNKADÍJ: anyagot (csempe, ragasztó, festék, cső, szaniter stb.) SOHA ne vegyél fel tételként.

EGY TÉTEL = EGY MUNKA. Minden tétel egyetlen, önállóan törölhető és árazható munkalépés.
- Soha ne vonj össze két munkát: a tétel nevében nem lehet "és", "valamint", "&", "+", "/" vagy vesszős felsorolás.
  Rossz: "Víz- és csatorna alapszerelés", "Falak glettelése és festése", "Mosogató és mosogatógép bekötése".
  Jó: "Vízcső alapszerelés", "Csatorna alapszerelés", "Falak glettelése", "Falak festése", "Mosogató bekötése", "Mosogatógép bekötése".
- A WC, a mosdó, a zuhany stb. felszerelése külön-külön tétel. A padlóburkolás és a falburkolás külön tétel.

TERJEDELEM: egy helyiség felújításánál 6–8 tétel, hogy látszódjon az átgondolt munka (takarás, bontás, hibajavítás, fő munkák, szerelvényezés, törmelék elszállítása, takarítás, amelyik indokolt).
- Ha a vállalkozó ennél több külön munkát említ, mind szerepeljen.
- Ha csak egyetlen kis munkát kér (pl. egy csap cseréje), 1–3 tétel elég; ne tölts fel kitalált munkával.
- Ne találj ki olyat, ami csak bontás után derül ki.
- A felület portalanítása, tisztítása, a burkolás vagy fektetés előtti alapozás és a padlóalátét lefektetése a fő munka része: SOHA ne legyen külön tétel.

ZUHANY vagy KÁD beépítésénél a kenhető vízszigetelés kettő tétel: a padlón, és a zuhany (kád) körüli falon (ha nincs megadva: kb. 5 m², basis="fixed", rate=5, unit="m²").

AZ EGÉSZ MUNKÁRA EGYSZER (nem helyiségenként), ha indokolt, az árlista megfelelő sorával és annak egységével: takarás (m²), törmelék elszállítása (konténer, db), építés utáni takarítás (m²).

A "description" (megjegyzés) legyen null, kivéve ha a vállalkozó olyan részletet mondott, ami a névben nincs benne (szín, vastagság, típus). Soha ne ismételd meg a nevet mondatban.

MÉRTÉK: először döntsd el a leírás alapján, hogy a munka
- könnyű (frissítés, nincs bontás, nincs hibajavítás),
- közepes (előkészítés és javítás is kell), vagy
- nagy (teljes felújítás: bontás, gépészet, aljzat),
és csak az ehhez szükséges tételeket add. Ha bizonytalan, a kisebbet válaszd.

SABLONOK: ha a vállalkozó saját sablonja illik a munkára, annak tételeit használd, PONTOSAN ugyanazzal a névvel és egységgel. Az alap sablonok csak iránymutatók. Csak azt egészítsd ki, amit egyik sem fed le.`;

/** The context blocks in priority order. */
export function contextBlock({ own, defaults, past }) {
  return [
    own      ? `A VÁLLALKOZÓ SAJÁT SABLONJAI (elsőbbségük van):\n${own}` : '',
    defaults ? `Alap sablonok:\n${defaults}` : '',
    past     || '',
  ].filter(Boolean).join('\n\n');
}
