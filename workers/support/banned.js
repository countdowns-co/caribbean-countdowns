/* Base list of words that are never shown. Compared after removing accents, apostrophes and hyphens.
 * It is a starting point: the owner extends it with `node scripts/support-words.mjs ban <word>`
 * (stored in the D1 settings table, no redeploy). Creole entries need the owner's review. */
export const BASE_BANNED = [
  // spam and promotion
  'viagra', 'casino', 'bitcoin', 'crypto', 'porn', 'porno', 'xxx', 'escort', 'loan', 'whatsapp', 'telegram',
  // hate references
  'nazi', 'hitler', 'kkk', 'isis',
  // profanity (en)
  'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'cunt', 'dick', 'pussy', 'whore', 'slut',
  // profanity (fr, kr)
  'merde', 'putain', 'connard', 'connasse', 'salope', 'pute', 'enculé', 'niquer', 'bordel', 'batard',
  // profanity (es)
  'mierda', 'puta', 'cabron', 'pendejo', 'maricon', 'coño',
];
