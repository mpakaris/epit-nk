/**
 * Maps a collective UUID to one of the curated mobile-pods workspace
 * colour palette entries. Uses the same hash as collectiveColor() so
 * the slot assignment is deterministic per collective.
 *
 * Returned object keys match the token names in .m-root (globals.css):
 *   bg    = pod strip background
 *   deep  = body / deep background
 *   fg    = text on bg
 *   soft  = muted text colour on bg
 *   glass = avatar circle background on bg
 *   glow  = decorative glow circle background
 *   plusBg / plusFg = dock "+" button colours
 */

// Document type colours to avoid: survey #0A7F72, offer #6D3FD1, project #1F2A3C
const PALETTE = [
  // cobalt
  { bg: '#2F5BFF', deep: '#0E1840', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.88)', glass: 'rgba(255,255,255,0.17)', glow: 'rgba(255,255,255,0.10)', plusBg: '#2F5BFF', plusFg: '#FFFFFF' },
  // orange
  { bg: '#FF8A2B', deep: '#241409', fg: '#0E1116', soft: 'rgba(14,17,22,0.80)',    glass: 'rgba(14,17,22,0.10)',    glow: 'rgba(255,255,255,0.22)', plusBg: '#FF8A2B', plusFg: '#0E1116' },
  // sky (replaces teal which clashed with survey colour #0A7F72)
  { bg: '#0284C7', deep: '#0C2340', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#0284C7', plusFg: '#FFFFFF' },
  // rose
  { bg: '#E11D48', deep: '#3B0618', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)', plusBg: '#E11D48', plusFg: '#FFFFFF' },
  // amber (replaces violet which was too close to offer colour #6D3FD1)
  { bg: '#D97706', deep: '#2D1A00', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.14)', glow: 'rgba(255,255,255,0.09)', plusBg: '#D97706', plusFg: '#FFFFFF' },
  // plum
  { bg: '#8E2C6F', deep: '#2C0C22', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#8E2C6F', plusFg: '#FFFFFF' },
  // steel
  { bg: '#3F5F78', deep: '#132330', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#3F5F78', plusFg: '#FFFFFF' },
  // indigo
  { bg: '#4338CA', deep: '#17144A', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#4338CA', plusFg: '#FFFFFF' },
  // brick
  { bg: '#9A3B26', deep: '#2E120C', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#9A3B26', plusFg: '#FFFFFF' },
  // lavender
  { bg: '#5B4B8A', deep: '#1E1833', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', glass: 'rgba(255,255,255,0.15)', glow: 'rgba(255,255,255,0.09)', plusBg: '#5B4B8A', plusFg: '#FFFFFF' },
];

export const PERSONAL_COLOR = {
  bg: '#15181E', deep: '#0D0F13', fg: '#FFFFFF', soft: 'rgba(255,255,255,0.76)',
  glass: 'rgba(255,255,255,0.09)', glow: 'rgba(255,255,255,0.05)',
  plusBg: '#FFFFFF', plusFg: '#15181E',
};

// Pass a number (color_slot from DB) for a stable, unique color.
// Pass a UUID string as fallback (hash-based, may collide).
export function podColor(slotOrId = '') {
  if (typeof slotOrId === 'number') {
    return PALETTE[Math.abs(slotOrId) % PALETTE.length];
  }
  let h = 0;
  for (let i = 0; i < slotOrId.length; i++) {
    h = Math.imul(31, h) + slotOrId.charCodeAt(i) | 0;
  }
  return PALETTE[Math.abs(h) % PALETTE.length];
}
