// The models the app calls. Prices for each are in aiRates.js.
export const MODELS = {
  small: 'gpt-6-luna',            // extraction, short answers, image reading
  work:  'gpt-6.2-sol',           // survey and offer lines, templates
  doc:   'gpt-5.2',               // older flagship: scanned PDFs, entry fill, template drafts
  embed: 'text-embedding-3-small',
  speech: 'scribe_v3',            // ElevenLabs
};
