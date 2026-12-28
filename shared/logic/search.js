// Finding an entry of a catalogue by what people really type: a Russian abbreviation («КазНУ», «ЕНУ»), a part of
// the name in Russian, Kazakh or English, a city, an inflected form («Сатпаева»), a typo («коледж») or the wrong
// keyboard layout («rfpye» instead of «казну»). Used by every institution picker and by the speciality picker.
//
// The matcher works on words: every word of the query must be found in the entry (in any of its fields), the more
// exact the hit and the more important the field, the higher the entry stands. No dependencies, runs in the browser
// and on the server.

const KAZAKH = { ә: 'а', ғ: 'г', қ: 'к', ң: 'н', ө: 'о', ұ: 'у', ү: 'у', һ: 'х', і: 'и' };

/**
 * A text as the search compares it: lower case, no diacritics («ё» → «е», «й» → «и», «é» → «e»), Kazakh letters as
 * their Russian neighbours, no soft and hard signs, no doubled letters, punctuation as spaces.
 */
export function foldText(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .normalize('NFC')
    .replace(/[әғқңөұүһі]/g, (c) => KAZAKH[c])
    .replace(/[ьъ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/(\p{L})\1+/gu, '$1')
    .trim();
}

const CYR_TO_LAT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ы: 'i', э: 'e', ю: 'iu', я: 'ia',
};

/**
 * One spelling for the Latin and the Cyrillic form of a name («Nazarbayev» and «Назарбаев» → «nazarbaev»,
 * «Toraighyrov» and «Торайгыров» → «toraigirov»). Takes a folded word.
 */
export function latinKey(word) {
  let s = /[а-я]/.test(word) ? word.replace(/[а-я]/g, (c) => CYR_TO_LAT[c] ?? c) : word;
  s = s
    .replace(/shch|sch/g, 'sh')
    .replace(/kh/g, 'h')
    .replace(/gh/g, 'g')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c(?!h)/g, 'k')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/x/g, 'ks')
    .replace(/[yj]/g, 'i')
    .replace(/^ie/, 'e')
    .replace(/([aeiou])i(?=[aeiou])/g, '$1')
    .replace(/(.)\1+/g, '$1');
  return s;
}

/** Case endings of Russian and Kazakh words as they look after folding («ий» → «ии», «ый» → «ыи»). */
const ENDINGS = new Set(['', 'а', 'я', 'у', 'ю', 'е', 'ы', 'и', 'о', 'ом', 'ем', 'ои', 'еи', 'ою', 'ам', 'ям', 'ах', 'ях', 'ов', 'ев', 'ого', 'его', 'ому', 'ему', 'ым', 'им', 'ых', 'их', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ую', 'юю', 'ии', 'ыи', 'ами', 'ями', 'ыми', 'ими', 'ин', 'ын', 'ен', 'де', 'да', 'ны', 'ни', 'ти', 'ты']);

/**
 * The same word in another case: «Сатпаеву» and «Сатпаев», «Караганды» and «Караганда», «медицинского» and
 * «медицинский». Both are Cyrillic, share at least four first letters and differ only in a case ending — so
 * abbreviations that merely look alike («КазНУ» and «КазНТУ») stay different words.
 */
function sameStem(a, b) {
  if (a.length < 5 || b.length < 5 || !/^[а-я]+$/.test(a) || !/^[а-я]+$/.test(b)) return false;
  let common = 0;
  while (common < a.length && common < b.length && a[common] === b[common]) common++;
  // An ending may begin one letter earlier than the words part («…ский» / «…ского» part after «ск»).
  for (const cut of [common, common - 1]) {
    if (cut >= 4 && ENDINGS.has(a.slice(cut)) && ENDINGS.has(b.slice(cut))) return true;
  }
  return false;
}

/** Edit distance with an early exit: is it at most `max`? */
function within(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row.push(v);
      if (v < best) best = v;
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

const EN_KEYS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RU_KEYS = 'йцукенгшщзхъфывапролджэячсмитьбюё';
const EN_TO_RU = Object.fromEntries([...EN_KEYS].map((c, i) => [c, RU_KEYS[i]]));
const RU_TO_EN = Object.fromEntries([...RU_KEYS].map((c, i) => [c, EN_KEYS[i]]));

/** The same keys on the other keyboard layout («rfpye» → «казну», «гсдф» → «ucla»); null when nothing would change. */
export function otherLayout(text) {
  const src = String(text ?? '').toLowerCase();
  const latin = (src.match(/[a-z]/g) || []).length;
  const cyr = (src.match(/[а-яё]/g) || []).length;
  if (!latin && !cyr) return null;
  const map = latin >= cyr ? EN_TO_RU : RU_TO_EN;
  const out = [...src].map((c) => map[c] ?? c).join('');
  return out === src ? null : out;
}

/** Words that name the kind of institution: they narrow the search when they match and never exclude an entry. */
const GENERIC = new Set(
  ['университет', 'университеті', 'university', 'uni', 'институт', 'institute', 'академия', 'academy', 'колледж', 'коледж', 'college', 'школа', 'school', 'лицей', 'lyceum', 'гимназия', 'вуз', 'мектеп', 'мектебі']
    .map(foldText),
);
/** Everyday compounds, opened into the words the names are written with. */
const COMPOUNDS = Object.fromEntries(
  Object.entries({
    медколледж: 'медицинский колледж',
    медучилище: 'медицинский колледж',
    педколледж: 'педагогический колледж',
    педучилище: 'педагогический колледж',
    музколледж: 'музыкальный колледж',
    музучилище: 'музыкальный колледж',
    юрколледж: 'юридический колледж',
    техколледж: 'технический колледж',
    агроколледж: 'аграрный колледж',
    медуниверситет: 'медицинский университет',
    мединститут: 'медицинский университет',
    медвуз: 'медицинский университет',
    медакадемия: 'медицинский',
    педуниверситет: 'педагогический университет',
    пединститут: 'педагогический университет',
    педвуз: 'педагогический университет',
    юрвуз: 'юридический университет',
    техвуз: 'технический университет',
    агроуниверситет: 'аграрный университет',
  }).map(([k, v]) => [foldText(k), foldText(v).split(' ')]),
);

/** Words that carry no meaning in a name. */
const NOISE = new Set(['им', 'имени', 'атындағы', 'of', 'the', 'and', 'и', 'в', 'на', 'for', 'named', 'after', 'at', 'in', 'de', 'di', 'г', 'город', 'города'].map(foldText));

const cache = new WeakMap();

/** @param {{ text: string, weight: number }[]} fields */
function indexFields(fields) {
  return fields
    .filter((f) => f && f.text)
    .map((f) => {
      const folded = foldText(f.text);
      const words = folded.split(' ').filter(Boolean);
      return { folded, weight: f.weight, words, keys: words.map(latinKey) };
    })
    .filter((f) => f.words.length);
}

/**
 * How exactly one word of the query is found in an indexed field: 12 — the field is this word, 10 — a whole word,
 * 7 — the beginning of a word, 6 — another case or another alphabet, 5 — the beginning in another alphabet,
 * 4 — inside a word, 3 and 2 — with a typo, 0 — not found. From 4 up the hit is exact, below it is a guess.
 */
function wordLevel(q, qKey, field) {
  let best = 0;
  for (let i = 0; i < field.words.length; i++) {
    const w = field.words[i];
    const k = field.keys[i];
    let s = 0;
    if (w === q) s = field.words.length === 1 ? 12 : 10;
    else if ((q.length >= 3 || (q.length === 2 && field.weight >= 2)) && w.startsWith(q)) s = 7;
    else if (sameStem(q, w)) s = 6;
    else if (q.length >= 2 && k === qKey) s = 6;
    else if (q.length >= 3 && qKey.length >= 3 && k.startsWith(qKey)) s = 5;
    else if (q.length >= 3 && w.includes(q)) s = 4;
    else if (q.length >= 5 && within(q, w.slice(0, Math.max(q.length, Math.min(w.length, q.length + 1))), q.length >= 9 ? 2 : 1)) s = 3;
    else if (qKey.length >= 5 && within(qKey, k.slice(0, Math.max(qKey.length, Math.min(k.length, qKey.length + 1))), 1)) s = 2;
    if (s > best) best = s;
    if (best === 12) break;
  }
  return best;
}

/** The score of an entry for the query (0 — does not match) and whether every word was found exactly. */
function scoreOf(fields, folded, words) {
  let total = 0;
  let exact = true;
  for (const word of words) {
    const key = latinKey(word);
    let best = 0;
    let level = 0;
    for (const f of fields) {
      const l = wordLevel(word, key, f);
      if (l * f.weight > best) best = l * f.weight;
      if (l > level) level = l;
    }
    if (!best) {
      if (GENERIC.has(word)) continue;
      return { score: 0, exact: false };
    }
    if (level < 4) exact = false;
    total += best;
  }
  if (!total) return { score: 0, exact: false };
  // The whole query is a name of the entry («кбту», «назарбаев университет») or the beginning of one.
  for (const f of fields) {
    if (f.folded === folded) total += 40 * f.weight;
    else if (f.folded.startsWith(folded)) total += 8 * f.weight;
  }
  return { score: total, exact };
}

/**
 * Entries that match the query, best first. `fieldsOf` returns the texts of an entry with their weights (computed
 * once per entry). An empty query returns the items as they are.
 * @template T
 * @param {T[]} items
 * @param {string} query
 * @param {(item: T) => { text: string, weight: number }[]} fieldsOf
 * @param {{ limit?: number }} [options]
 * @returns {T[]}
 */
export function searchItems(items, query, fieldsOf, options = {}) {
  const limit = options.limit ?? Infinity;
  const ranked = rankItems(items, query, fieldsOf);
  return (ranked === null ? items : ranked.map((x) => x.item)).slice(0, limit);
}

/**
 * The same search with the score of every hit, best first — to compare hits of different lists (a closer match
 * under another tab). `null` for an empty query.
 * @template T
 * @param {T[]} items
 * @param {string} query
 * @param {(item: T) => { text: string, weight: number }[]} fieldsOf
 * @returns {{ item: T, score: number }[] | null}
 */
export function rankItems(items, query, fieldsOf) {
  const run = (text) => {
    const folded = foldText(text);
    const all = folded.split(' ').filter(Boolean).flatMap((w) => COMPOUNDS[w] || [w]);
    const words = all.filter((w) => !NOISE.has(w));
    const used = words.length ? words : all;
    if (!used.length) return null;
    const scored = [];
    items.forEach((item, order) => {
      let fields = cache.get(item);
      if (!fields) {
        fields = indexFields(fieldsOf(item));
        if (item && typeof item === 'object') cache.set(item, fields);
      }
      const { score, exact } = scoreOf(fields, used.join(' '), used);
      if (score > 0) scored.push({ item, score, exact, order });
    });
    // A typo-tolerant guess («казну» ~ «казнму») is offered only when nothing matches the query as it is typed.
    const sure = scored.filter((x) => x.exact);
    const shown = sure.length ? sure : scored;
    shown.sort((a, b) => b.score - a.score || a.order - b.order);
    return shown.map((x) => ({ item: x.item, score: x.score }));
  };
  const first = run(query);
  if (first === null) return null;
  if (first.length) return first;
  const swapped = otherLayout(query);
  return swapped ? run(swapped) || [] : [];
}

const CATEGORY_WORDS = {
  university: 'университет вуз институт university',
  college: 'колледж college техникум училище',
  school: 'школа лицей гимназия school мектеп',
};

/** How people also call the cities: the adjective of a name («Алматинский …») and former or second names. */
const CITY_FORMS = [
  ['алматы', 'алматинский алма-ата'],
  ['астана', 'астанинский нур-султан нурсултан столица'],
  ['шымкент', 'шымкентский чимкент'],
  ['караганда', 'карагандинский қарағанды'],
  ['актобе', 'актюбинский актюбинск ақтөбе'],
  ['павлодар', 'павлодарский'],
  ['семей', 'семейский семипалатинск'],
  ['усть-каменогорск', 'усть-каменогорский оскемен өскемен'],
  ['костанай', 'костанайский кустанай'],
  ['петропавловск', 'петропавловский қызылжар'],
  ['атырау', 'атырауский гурьев'],
  ['актау', 'актауский ақтау'],
  ['тараз', 'таразский жамбыл джамбул'],
  ['кызылорда', 'кызылординский қызылорда'],
  ['талдыкорган', 'талдыкорганский талдықорған'],
  ['туркестан', 'туркестанский түркістан'],
  ['кокшетау', 'кокшетауский көкшетау'],
  ['уральск', 'уральский орал'],
  ['каскелен', 'каскеленский'],
  ['экибастуз', 'экибастузский'],
  ['темиртау', 'темиртауский'],
  ['жезказган', 'жезказганский'],
].map(([city, forms]) => [foldText(city), forms]);

function cityForms(city) {
  const folded = foldText(city);
  return CITY_FORMS.filter(([key]) => folded.includes(key)).map(([, forms]) => forms).join(' ');
}

/** What an institution is searched by: short names and aliases first, then full names, then the place and programmes. */
export function institutionFields(u) {
  return [
    { text: u.shortName, weight: 3 },
    { text: u.ruShort, weight: 3 },
    ...(u.aliases || []).map((text) => ({ text, weight: 3 })),
    { text: u.ruName, weight: 2 },
    { text: u.name, weight: 2 },
    { text: u.nativeName, weight: 2 },
    { text: u.city, weight: 1 },
    { text: cityForms(u.city), weight: 1 },
    { text: u.country, weight: 1 },
    { text: CATEGORY_WORDS[u.category || 'university'], weight: 0.5 },
    ...(u.flagshipPrograms || []).map((text) => ({ text, weight: 0.6 })),
  ];
}

/** Institutions that match what the applicant typed, best first. */
export function searchInstitutions(list, query, options) {
  return searchItems(list, query, institutionFields, options);
}

/** Institutions that match, each with its score (best first); an empty list for an empty query. */
export function rankInstitutions(list, query) {
  return rankItems(list, query, institutionFields) || [];
}

/** Ids of the institutions that match the query — for filtering a list that keeps its own order. */
export function matchingIds(list, query) {
  return new Set(searchInstitutions(list, query).map((u) => u.id));
}
