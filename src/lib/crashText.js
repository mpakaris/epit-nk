// Texts for the crash pages. They cannot rely on next-intl: the failure may be in the layout itself.
const TEXT = {
  hu: { title: 'Valami elromlott', body: 'Az oldal nem tudott betölteni. Az adataid megvannak.', retry: 'Újra', home: 'Kezdőlap', missing: 'Ez az oldal nem található' },
  de: { title: 'Etwas ist schiefgelaufen', body: 'Die Seite konnte nicht geladen werden. Deine Daten sind noch da.', retry: 'Erneut versuchen', home: 'Zur Startseite', missing: 'Diese Seite wurde nicht gefunden' },
  en: { title: 'Something went wrong', body: 'This page could not be loaded. Your data is still there.', retry: 'Try again', home: 'Home', missing: 'This page was not found' },
};

export function crashText() {
  const locale = typeof document === 'undefined' ? null : document.cookie.match(/NEXT_LOCALE=(\w\w)/)?.[1];
  return TEXT[locale] || TEXT.hu;
}
