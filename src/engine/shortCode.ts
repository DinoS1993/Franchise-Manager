/**
 * Real-broadcast 3-letter club code generator (`deriveClubShortCode`).
 * Strips standard club prefixes/suffixes (`AC`, `FC`, `FK`, `SC`, `BC`, `HC`, `KK`, `RK`, `SK`, etc.)
 * so names like `AC Valen` -> `VAL`, `FK Jadran` -> `JAD`, `FC Nordstern` -> `NOR`, `KK Jadranski` -> `JAD`.
 */

const CLUB_AFFIX_TOKENS = new Set([
  'AC',
  'FC',
  'FK',
  'SC',
  'BC',
  'HC',
  'VC',
  'RC',
  'TC',
  'WP',
  'PC',
  'KK',
  'RK',
  'VK',
  'OK',
  'HK',
  'SK',
  'NK',
  'OFK',
  'ZFK',
  'WFC',
  'AFC',
  'CFC',
  'SFC',
  'AS',
  'CF',
  'CD',
  'UD',
  'SD',
  'CA',
  'CS',
  'EC',
  'SV',
  'BV',
  'TSV',
  'SS',
  'US',
  'IF',
  'BK',
  'IK',
  'AIK',
  'KS',
  'AO',
  'PAE',
  'KAE',
  'GKS',
  'MKS',
  'HNK',
  'GNK',
  'RNK',
  'CLUB',
  'CLUBE',
  'TEAM',
  'W',
]);

const LEADING_TITLE_TOKENS = new Set(['REAL', 'SPORTING', 'FEMENI', 'UNION']);
const TRAILING_QUALIFIER_TOKENS = new Set([
  'UNITED',
  'UTD',
  'CITY',
  'ATHLETIC',
  'ATHLETICS',
  'PRO',
  'TENNIS',
  'AQUATICS',
]);

function normalizeWords(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Previous shortCode implementation kept solely for migrating existing saves
 * whose club/AI codes still match the old prefix-letter formula (`AVA`, `FJA`, `FNO`, etc.).
 */
export function deriveLegacyShortCode(name: string): string {
  const parts = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1].slice(0, 2)).toUpperCase();
  }
  return (parts[0] ?? 'FMC').slice(0, 3).toUpperCase();
}

function buildCandidates(name: string): string[] {
  const rawWords = normalizeWords(name);
  if (rawWords.length === 0) return ['VAL'];

  // Strip club prefixes/suffixes (AC, FC, FK, BC, KK, RK, SC, HC, etc.)
  let core = rawWords.filter((w) => !CLUB_AFFIX_TOKENS.has(w));
  if (core.length === 0) core = [...rawWords];

  // Strip generic leading titles (Sporting Valen -> Valen, Real Solaria -> Solaria)
  while (core.length >= 2 && LEADING_TITLE_TOKENS.has(core[0])) {
    core = core.slice(1);
  }
  // Strip generic trailing qualifiers (Solara United -> Solara, RK Balkan Pro -> Balkan)
  while (core.length >= 2 && TRAILING_QUALIFIER_TOKENS.has(core[core.length - 1])) {
    core = core.slice(0, -1);
  }

  const primary = core[0];
  const joined = core.join('');
  const candidates: string[] = [];
  const push = (code: string) => {
    const clean = code.replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (clean.length === 3 && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  // 1. Broadcast standard: first 3 letters of the core club/city word (AC Valen -> VAL, FK Jadran -> JAD)
  if (primary.length >= 3) {
    push(primary.slice(0, 3));
  } else if (joined.length >= 3) {
    push(joined.slice(0, 3));
  }

  // 2. Collision fallbacks (e.g. Sporting Valen when VAL is taken -> SPV, VLN; Jadran -> JDR)
  if (rawWords.length >= 2 && !CLUB_AFFIX_TOKENS.has(rawWords[0]) && rawWords[0] !== primary) {
    push(rawWords[0].slice(0, 2) + primary[0]);
    push(rawWords[0][0] + primary.slice(0, 2));
  }
  if (core.length >= 2) {
    push(core[0].slice(0, 2) + core[1][0]);
    push(core[0][0] + core[1].slice(0, 2));
  }
  // Consonant skeleton fallback (e.g. JADRAN -> JDR, VALEN -> VLN)
  if (primary.length >= 4) {
    const consonants = primary[0] + primary.slice(1).replace(/[AEIOU]/g, '');
    if (consonants.length >= 3) push(consonants.slice(0, 3));
    push(primary[0] + primary[2] + primary[3]);
    push(primary[0] + primary[1] + primary[primary.length - 1]);
  }
  if (joined.length >= 3) {
    push(joined.slice(0, 3));
  }

  if (candidates.length === 0) {
    return [(joined || 'CLB').padEnd(3, 'X').slice(0, 3)];
  }
  return candidates;
}

export function deriveClubShortCode(name: string, usedCodes?: ReadonlySet<string>): string {
  const candidates = buildCandidates(name);
  if (!usedCodes || usedCodes.size === 0) {
    return candidates[0];
  }
  for (const cand of candidates) {
    if (!usedCodes.has(cand)) return cand;
  }
  const base = candidates[0].slice(0, 2);
  for (let n = 2; n <= 9; n++) {
    const numbered = `${base}${n}`;
    if (!usedCodes.has(numbered)) return numbered;
  }
  return candidates[0];
}
