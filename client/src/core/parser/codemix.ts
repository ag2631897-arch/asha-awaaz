// Indian Code-Mix, Phonetic & Suffix-Aware Resolver.
// Handles speakers mixing Hindi, English, Marathi, Bengali, Gujarati, South Indian & rural
// dialects inside a single sentence — plus common accent/ASR spelling variations
// (e.g. nabjaat→navjaat, bajan→vajan, calshium→calcium, ironchi→iron, tarikhla→tarikh)
// without mistaking patient names for keywords.

export interface CodeMixResolution {
  raw: string;
  resolved: string;
  method: 'suffix' | 'phonetic' | 'fuzzy';
}

const isLatinWord = (s: string) => /^[a-z]+$/.test(s);
const isDevWord = (s: string) => /^[\u0900-\u097F]+$/.test(s);

/**
 * Indian phonetic skeleton for Roman/Hinglish and Devanagari words.
 * Collapses high-frequency accent & ASR equivalences:
 *  - v/w ↔ b (vajan/bajan, navjaat/nabjaat, visit/bisit)
 *  - ph ↔ f (pholic/folic, saphed/safed)
 *  - z ↔ j (zyada/jyada, vazan/vajan)
 *  - sh ↔ s (calshium/kalsium, shishu/sisu)
 *  - aspirated stops (bh→b, dh→d, th→t, kh→k, gh→g, chh→ch)
 *  - vowel length & doubled letters (aa→a, ee→i, oo→u, tt→t)
 */
export function indicPhoneticKey(word: string): string {
  if (isLatinWord(word)) {
    let s = word;
    s = s.replace(/ph/g, 'f');
    s = s.replace(/chh/g, 'ch');
    s = s.replace(/sh/g, 's');
    s = s.replace(/th/g, 't');
    s = s.replace(/dh/g, 'd');
    s = s.replace(/bh/g, 'b');
    s = s.replace(/gh/g, 'g');
    s = s.replace(/kh/g, 'k');
    s = s.replace(/c(?!h)/g, 'k');
    s = s.replace(/[vw]/g, 'b');
    s = s.replace(/z/g, 'j');
    s = s.replace(/y/g, 'i');
    s = s.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/aa/g, 'a');
    s = s.replace(/(.)\1+/g, '$1');
    s = s.replace(/h$/g, '');
    return s;
  }

  if (isDevWord(word)) {
    let s = word;
    s = s.replace(/ी/g, 'ि').replace(/ू/g, 'ु').replace(/ै/g, 'े').replace(/ौ/g, 'ो');
    s = s.replace(/[शष]/g, 'स');
    s = s.replace(/व/g, 'ब');
    s = s.replace(/ण/g, 'न');
    s = s.replace(/भ/g, 'ब').replace(/घ/g, 'ग').replace(/ध/g, 'द').replace(/थ/g, 'त').replace(/ख/g, 'क').replace(/फ/g, 'प');
    s = s.replace(/ं/g, 'न');
    return s;
  }

  return word;
}

/** Case/dialect suffixes commonly glued to stems during Indian code-mixing. */
const LATIN_SUFFIXES = ['chi', 'cha', 'che', 'wa', 'la', 'er', 'ka', 'ki', 'ke', 's'];
const DEV_SUFFIXES = ['ची', 'चा', 'चे', 'ला', 'वा', 'को', 'का', 'की', 'के'];
const BEN_SUFFIXES = ['ের', 'কে', 'টা', 'টি'];

export function stripMixedSuffix(word: string): string | null {
  if (isLatinWord(word) && word.length >= 6) {
    for (const suf of LATIN_SUFFIXES) {
      if (word.endsWith(suf) && word.length - suf.length >= 4) {
        return word.slice(0, -suf.length);
      }
    }
  }
  if (isDevWord(word) && word.length >= 5) {
    for (const suf of DEV_SUFFIXES) {
      if (word.endsWith(suf) && word.length - suf.length >= 3) {
        return word.slice(0, -suf.length);
      }
    }
  }
  if (/^[\u0980-\u09FF]+$/.test(word) && word.length >= 5) {
    for (const suf of BEN_SUFFIXES) {
      if (word.endsWith(suf) && word.length - suf.length >= 3) {
        return word.slice(0, -suf.length);
      }
    }
  }
  return null;
}

/** Fast bounded Levenshtein distance (returns > maxDist early). */
export function editDistance(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Unambiguous long domain keywords safe for phonetic & distance-1 fuzzy matching.
 * Short words and name-like tokens are deliberately excluded to avoid ever corrupting patient names.
 */
const SAFE_FUZZY_CANONS = new Set([
  'anc_kw',
  'hbnc_kw',
  'hbyc_kw',
  'mahina',
  'tarikh',
  'visit',
  'agli',
  'vajan',
  'bukhar',
  'degree',
  'iron',
  'calcium',
  'folic_acid',
  'paracetamol',
  'albendazole',
  'salah',
  'teeka',
  'child',
  'hafta',
]);

export interface FuzzyIndex {
  phoneticMap: Map<string, string>;
  fuzzyEntries: Array<{ form: string; canon: string }>;
}

export function buildFuzzyIndex(synonymMap: Map<string, string>): FuzzyIndex {
  const phoneticMap = new Map<string, string>();
  const fuzzyEntries: Array<{ form: string; canon: string }> = [];

  for (const [form, canon] of synonymMap.entries()) {
    if (!SAFE_FUZZY_CANONS.has(canon)) continue;
    if (form.length < 4) continue;
    const pk = indicPhoneticKey(form);
    if (pk.length >= 4 && !phoneticMap.has(pk)) {
      phoneticMap.set(pk, canon);
    }
    if (form.length >= 5 && (isLatinWord(form) || isDevWord(form))) {
      fuzzyEntries.push({ form, canon });
    }
  }
  return { phoneticMap, fuzzyEntries };
}

/**
 * Attempt suffix-strip → Indian phonetic match → bounded edit-distance fuzzy match
 * for a token that did not match the exact synonym table.
 */
export function resolveCodeMixWord(
  word: string,
  synonymMap: Map<string, string>,
  index: FuzzyIndex,
  allowFuzzy: boolean,
): CodeMixResolution | null {
  if (word.length < 4 || /^\d/.test(word)) return null;

  // 1. Cross-language suffix stripping (e.g. "ironchi" → "iron", "tarikhla" → "tarikh")
  const stem = stripMixedSuffix(word);
  if (stem) {
    const direct = synonymMap.get(stem);
    if (direct && SAFE_FUZZY_CANONS.has(direct)) {
      return { raw: word, resolved: direct, method: 'suffix' };
    }
  }

  // 2. Indian phonetic skeleton match (e.g. "nabjaat" → "hbnc_kw", "bajan" → "vajan", "calshium" → "calcium")
  if (word.length >= 5 || (isDevWord(word) && word.length >= 4)) {
    const pk = indicPhoneticKey(word);
    const hit = index.phoneticMap.get(pk);
    if (hit) return { raw: word, resolved: hit, method: 'phonetic' };
  }

  // 3. Bounded typo / accent fuzzy match (distance 1 for len >= 6, never on first token/name)
  if (allowFuzzy && word.length >= 6) {
    const isLat = isLatinWord(word);
    const isDev = isDevWord(word);
    if (!isLat && !isDev) return null;
    for (const entry of index.fuzzyEntries) {
      if (isLat && !isLatinWord(entry.form)) continue;
      if (isDev && !isDevWord(entry.form)) continue;
      if (entry.form[0] !== word[0]) continue; // same starting sound guards against false matches
      const maxD = word.length >= 8 ? 2 : 1;
      if (editDistance(word, entry.form, maxD) <= maxD) {
        return { raw: word, resolved: entry.canon, method: 'fuzzy' };
      }
    }
  }

  return null;
}

// ---- Detect languages/dialects present in a single utterance (for transparent UI feedback) ----

const MARATHI_MARKERS = new Set([
  'ताई', 'मावशी', 'गरोदर', 'बाळ', 'दिवस', 'पुढची', 'पुढील', 'भेट', 'उद्या', 'परवा', 'दीडशे', 'नव्वद', 'दिली', 'आहे', 'होय', 'नाही',
  'tai', 'mavshi', 'garodar', 'pudhchi', 'pudhil', 'bhet', 'udya', 'parva', 'deedshe', 'navvad', 'dili', 'aahe', 'hoy', 'barobar',
]);
const BENGALI_MARKERS = new Set([
  'দিদি', 'বৌদি', 'গর্ভবতী', 'নবজাতক', 'শিশু', 'মাস', 'দিন', 'পরের', 'ভিজিট', 'আগামীকাল', 'ওজন', 'বড়ি',
  'boudi', 'nobojatok', 'porer', 'agamikal', 'ojon', 'bodi', 'gorbhoboti', 'diyechi', 'dersho',
]);
const DIALECT_MARKERS = new Set([
  'महिनवा', 'महीनो', 'बच्चवा', 'टाबर', 'छोरा', 'छोरी', 'लइका', 'भौजी', 'काकी', 'माई', 'बाईसा', 'दई', 'काल्हि', 'काले', 'बा', 'हउ', 'बटे',
  'mahinwa', 'bacchwa', 'bhauji', 'kaki', 'baisa', 'bate', 'paon', 'pasli', 'sadhe', 'garam', 'safed', 'laal', 'lal',
]);
const ENGLISH_MARKERS = new Set([
  'bp', 'by', 'month', 'months', 'day', 'days', 'pregnant', 'newborn', 'baby', 'child', 'weight', 'kg',
  'iron', 'calcium', 'tablets', 'tablet', 'next', 'visit', 'tomorrow', 'week', 'temperature', 'fever', 'bleeding', 'given',
]);

export function detectLanguagesInUtterance(rawTranscript: string, foldedTokens: string[]): string[] {
  const langs: string[] = [];
  const hasDev = /[\u0900-\u097F]/.test(rawTranscript);
  const hasBen = /[\u0980-\u09FF]/.test(rawTranscript);
  const hasGuj = /[\u0A80-\u0AFF]/.test(rawTranscript);
  const hasOdi = /[\u0B00-\u0B7F]/.test(rawTranscript);
  const hasTel = /[\u0C00-\u0C7F]/.test(rawTranscript);
  const hasTam = /[\u0B80-\u0BFF]/.test(rawTranscript);
  const hasKan = /[\u0C80-\u0CFF]/.test(rawTranscript);
  const hasMal = /[\u0D00-\u0D7F]/.test(rawTranscript);

  let hasMarathi = false;
  let hasBengali = hasBen;
  let hasDialect = false;
  let hasEnglish = false;
  let hasHindi = false;

  for (const w of foldedTokens) {
    if (MARATHI_MARKERS.has(w)) hasMarathi = true;
    if (BENGALI_MARKERS.has(w)) hasBengali = true;
    if (DIALECT_MARKERS.has(w)) hasDialect = true;
    if (ENGLISH_MARKERS.has(w)) hasEnglish = true;
    if (['mahina', 'tarikh', 'agli', 'goli', 'salah', 'bukhar', 'vajan', 'navjaat', 'garbhvati', 'saatvaan', 'dedh', 'sau', 'kal', 'parso', 'baad', 'din', 'ki', 'di', 'hai', 'ben', 'didi'].includes(w)) {
      hasHindi = true;
    }
  }

  if (hasHindi || (hasDev && !hasMarathi)) langs.push('Hindi/Hinglish');
  if (hasDialect) langs.push('Rural Dialect');
  if (hasMarathi) langs.push('Marathi');
  if (hasBengali) langs.push('Bengali');
  if (hasGuj) langs.push('Gujarati');
  if (hasOdi) langs.push('Odia');
  if (hasTel) langs.push('Telugu');
  if (hasTam) langs.push('Tamil');
  if (hasKan) langs.push('Kannada');
  if (hasMal) langs.push('Malayalam');
  if (hasEnglish) langs.push('English');

  return langs;
}
