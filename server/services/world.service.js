// Search in the open world list of universities (Hipo «university-domains-list»: ~10 000 universities of
// ~200 countries with their official domains, MIT licence). The list (≈2 MB) is downloaded once, kept in memory
// for a day and in the system temp folder for a week, so restarts of the dev server and cold starts of the
// function do not download it again. When the source cannot be reached, the last copy keeps working.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { UNIVERSITY_DATABASE } from '../../shared/data/universities/index.js';
import { COUNTRY_RU, worldId, worldWebsite } from '../../shared/logic/world.js';
import { foldText, latinKey } from '../../shared/logic/search.js';
import { upstream } from '../utils/errors.js';

const SOURCE_URL = 'https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json';
const CACHE_FILE = path.join(os.tmpdir(), 'uniroute-world-universities.json');
const MEMORY_TTL = 24 * 3600_000;
const DISK_TTL = 7 * 24 * 3600_000;

let memory = null; // { items, loadedAt }
let loading = null;

/** Lower case, no accents, letters and digits only — so «Université» matches «universite». */
const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

/** Official hosts of the knowledge base → id, to recognise a university UniRoute already knows in full. */
const KB_HOSTS = (() => {
  const map = new Map();
  for (const u of UNIVERSITY_DATABASE) {
    for (const url of [u.links?.website, u.officialPortalUrl, u.links?.admissions]) {
      const host = hostOf(url);
      if (host && !map.has(host)) map.set(host, u.id);
    }
  }
  return map;
})();

/** «kbtu» of kbtu.kz and kbtu.edu.kz: the first label that is not a service prefix (www, en, admission…). */
const SERVICE_LABELS = new Set(['www', 'en', 'eng', 'english', 'new', 'neweng', 'admission', 'admissions', 'apply', 'future', 'welcome', 'oia', 'isc', 'iso', 'is', 'sie', 'study']);
const coreLabel = (host) => host.split('.').find((label) => !SERVICE_LABELS.has(label)) || '';

/** The same core label inside one country (kbtu.kz ↔ kbtu.edu.kz) — never across countries, to avoid false matches. */
const KB_CORE = (() => {
  const map = new Map();
  for (const u of UNIVERSITY_DATABASE) {
    const host = hostOf(u.links?.website || u.officialPortalUrl);
    const core = coreLabel(host);
    // Universities come first in the base, so a university wins over its own college (kbtu ↔ kbtu_college).
    if (core.length >= 3 && !map.has(`${u.country}|${core}`)) map.set(`${u.country}|${core}`, u.id);
  }
  return map;
})();

function inBaseOf(domains, countryCode) {
  for (const raw of domains) {
    const domain = String(raw).toLowerCase().replace(/^www\./, '');
    if (KB_HOSTS.has(domain)) return KB_HOSTS.get(domain);
    for (const [host, id] of KB_HOSTS) if (host.endsWith(`.${domain}`)) return id;
  }
  const country = COUNTRY_RU[countryCode];
  if (!country) return null;
  for (const raw of domains) {
    const core = coreLabel(String(raw).toLowerCase());
    if (core.length >= 3 && KB_CORE.has(`${country}|${core}`)) return KB_CORE.get(`${country}|${core}`);
  }
  return null;
}

/** English names of cities the list writes in the local language (the query may use either). */
const ALIASES = {
  munich: ['munchen'], munchen: ['munich'],
  cologne: ['koln'], koln: ['cologne'],
  vienna: ['wien'], wien: ['vienna'],
  prague: ['praha', 'prague'], praha: ['prague'],
  warsaw: ['warszawa', 'warsaw'], warszawa: ['warsaw'],
  milan: ['milano'], milano: ['milan'],
  turin: ['torino'], torino: ['turin'],
  rome: ['roma'], roma: ['rome'],
  florence: ['firenze'], firenze: ['florence'],
  naples: ['napoli'], napoli: ['naples'],
  venice: ['venezia'], venezia: ['venice'],
  lisbon: ['lisboa'], lisboa: ['lisbon'],
  geneva: ['geneve'], geneve: ['geneva'],
  brussels: ['bruxelles', 'brussel'],
  copenhagen: ['kobenhavn'],
  gothenburg: ['goteborg'],
  seville: ['sevilla'],
  moscow: ['moskva', 'moscow'],
  technical: ['technische', 'technical', 'tecnica', 'technique'],
  university: ['universitat', 'universite', 'universita', 'universidad', 'universiteit', 'university'],
};
const variants = (token) => [token, ...(ALIASES[token] || [])];

/** Words that carry no meaning in a university name («University of Vienna» ↔ «Universität Wien»). */
const STOP_WORDS = new Set(['of', 'the', 'and', 'for', 'at', 'in', 'de', 'du', 'des', 'la', 'le', 'di', 'del', 'der', 'die', 'das', 'und', 'y', 'e']);

// ---------------------------------------------------------------------------
// Queries in Russian. The list writes every name in English (or the local language), while an applicant types
// «МГУ», «Оксфорд», «медицинский университет Бишкек». Three steps turn such a query into what the list knows:
// 1) names and abbreviations everybody uses → the name as the list writes it;
// 2) common words of names and cities → English;
// 3) anything else is compared by sound («Назарбаев» ↔ «Nazarbayev», «Томск» ↔ «Tomsk»).

/** How people call a university → the words of its name in the list. Checked against the list in the tests. */
const RU_NAMES = [
  // Russia — the most frequent destination abroad that the knowledge base does not cover
  ['мгу', 'lomonosov moscow state university'],
  ['ломоносова', 'lomonosov'],
  ['вшэ', 'higher school economics'],
  ['ниу вшэ', 'higher school economics'],
  ['высшая школа экономики', 'higher school economics'],
  ['вышка', 'higher school economics'],
  ['мфти', 'moscow institute physics technology'],
  ['физтех', 'moscow institute physics technology'],
  ['спбгу', 'st petersburg state university'],
  ['итмо', 'itmo'],
  ['мгту', 'bauman'],
  ['бауманка', 'bauman'],
  ['баумана', 'bauman'],
  ['мгимо', 'mgimo'],
  ['мисис', 'moscow steel alloys'],
  ['рэу', 'plekhanov'],
  ['плеханова', 'plekhanov'],
  ['плехановка', 'plekhanov'],
  ['сеченова', 'sechenov'],
  ['первый мед', 'sechenov'],
  ['нгу', 'novosibirsk state university'],
  ['кфу', 'kazan state university'],
  ['урфу', 'ural federal university'],
  ['тгу', 'tomsk state university'],
  ['тпу', 'tomsk polytechnic university'],
  ['тусур', 'tomsk control systems radioelectronics'],
  ['омгту', 'omsk state technical university'],
  ['омгу', 'omsk state university'],
  // The world's best known names, as they are written in Russian
  ['оксфорд', 'oxford'],
  ['кембридж', 'cambridge'],
  ['гарвард', 'harvard'],
  ['стэнфорд', 'stanford'],
  ['стенфорд', 'stanford'],
  ['йель', 'yale'],
  ['принстон', 'princeton'],
  ['сорбонна', 'sorbonne'],
  ['сорбона', 'sorbonne'],
  ['гейдельберг', 'heidelberg'],
  ['эдинбург', 'edinburgh'],
  ['манчестер', 'manchester'],
  ['имперский колледж', 'imperial college'],
  ['лондонская школа экономики', 'london school economics'],
  ['лшэ', 'london school economics'],
  ['ауца', 'american university central asia'],
  ['крсу', 'kyrgyz russian slavic university'],
  ['манас', 'manas'],
].map(([ru, en]) => [foldText(ru), en]);

/** First letters of a Russian word → the English word of a name (the stem matches every case and gender). */
const RU_STEMS = [
  ['университет', 'universit'], ['универ', 'universit'], ['институт', 'institut'], ['академи', 'academ'], ['колледж', 'college'], ['школ', 'school'],
  ['консерватори', 'conservator'], ['государствен', 'state'], ['национальн', 'national'], ['федеральн', 'federal'], ['международн', 'international'],
  ['технич', 'techn'], ['технолог', 'techn'], ['политех', 'polytechn'], ['медицин', 'medic'], ['педагог', 'pedagog'], ['аграрн', 'agr'], ['сельскохоз', 'agr'],
  ['экономи', 'econom'], ['финанс', 'financ'], ['юридич', 'law'], ['гуманитарн', 'humanit'], ['лингвист', 'linguist'], ['архитект', 'architect'], ['строител', 'civil'],
  ['нефт', 'oil'], ['горн', 'mining'], ['авиацион', 'aviation'], ['транспорт', 'transport'], ['искусств', 'art'], ['культур', 'cultur'], ['спорт', 'sport'],
  ['американск', 'american'], ['британск', 'british'], ['российск', 'russian'], ['русск', 'russian'], ['славянск', 'slav'], ['турецк', 'turk'], ['немецк', 'german'], ['европейск', 'europ'], ['азиатск', 'asia'], ['центральн', 'central'],
  // Cities and countries that sound different in English
  ['москв', 'moscow'], ['московск', 'moscow'], ['петербург', 'petersburg'], ['питер', 'petersburg'], ['спб', 'petersburg'], ['санкт', 'st'],
  ['казанск', 'kazan'], ['новосибирск', 'novosibirsk'], ['томск', 'tomsk'], ['омск', 'omsk'], ['уральск', 'ural'], ['сибирск', 'siberia'], ['екатеринбург', 'ural'],
  ['бишкек', 'bishkek'], ['кыргыз', 'kyrgyz'], ['киргиз', 'kyrgyz'], ['ташкент', 'tashkent'], ['узбек', 'uzbek'], ['самарканд', 'samarkand'],
  ['стамбул', 'istanbul'], ['анкар', 'ankara'], ['лондон', 'london'], ['париж', 'paris'], ['берлин', 'berlin'], ['мюнхен', 'munich'], ['вен', 'vienna'], ['праг', 'prague'], ['пражск', 'prague'],
  ['варшав', 'warsaw'], ['будапешт', 'budapest'], ['рим', 'rome'], ['милан', 'milan'], ['мадрид', 'madrid'], ['барселон', 'barcelona'], ['пекин', 'peking'], ['шанхай', 'shanghai'],
  ['токи', 'tokyo'], ['сеул', 'seoul'], ['дубай', 'dubai'], ['минск', 'minsk'], ['белорус', 'belarus'], ['баку', 'baku'], ['тбилис', 'tbilisi'], ['ереван', 'yerevan'], ['душанбе', 'dushanbe'],
].map(([ru, en]) => [foldText(ru), en]);
/** The country of a city: when no name holds the city («медицинский университет Бишкек»), the country is searched. */
const CITY_COUNTRY = {
  moscow: 'RU', petersburg: 'RU', kazan: 'RU', novosibirsk: 'RU', tomsk: 'RU', omsk: 'RU', bishkek: 'KG', tashkent: 'UZ', samarkand: 'UZ', istanbul: 'TR', ankara: 'TR',
  london: 'GB', paris: 'FR', berlin: 'DE', munich: 'DE', vienna: 'AT', prague: 'CZ', warsaw: 'PL', budapest: 'HU', rome: 'IT', milan: 'IT', madrid: 'ES', barcelona: 'ES',
  peking: 'CN', shanghai: 'CN', tokyo: 'JP', seoul: 'KR', dubai: 'AE', minsk: 'BY', baku: 'AZ', tbilisi: 'GE', yerevan: 'AM', dushanbe: 'TJ',
};

const KIND_WORDS = new Set(['universit', 'institut', 'academ', 'college', 'school']);

/** Short stems only as the whole word («вен» is «Вена», not the start of «венгерский»). */
const WHOLE_STEMS = new Set(['вен', 'рим', 'горн', 'нефт', 'спб']);

/** «в Турции», «Германия» in a query pick the country instead of looking for the word in the names. */
const COUNTRY_WORDS = (() => {
  const map = new Map();
  for (const [code, name] of Object.entries(COUNTRY_RU)) {
    const words = foldText(name).split(' ');
    if (words.length === 1 && words[0].length >= 4) map.set(words[0], code);
  }
  for (const [word, code] of [['сша', 'US'], ['америка', 'US'], ['штаты', 'US'], ['англия', 'GB'], ['британия', 'GB'], ['корея', 'KR'], ['эмираты', 'AE'], ['оаэ', 'AE'], ['гонконг', 'HK'], ['чехия', 'CZ']]) map.set(foldText(word), code);
  return map;
})();
function countryOfWord(word) {
  if (COUNTRY_WORDS.has(word)) return COUNTRY_WORDS.get(word);
  if (word.length < 5) return '';
  // Another case of the same name: «Турции», «Германию», «Китае»
  const stem = word.slice(0, Math.max(4, word.length - 2));
  for (const [name, code] of COUNTRY_WORDS) if (name.length >= 5 && Math.abs(name.length - word.length) <= 2 && name.startsWith(stem)) return code;
  return '';
}

const RU_NOISE = new Set(['в', 'во', 'на', 'из', 'и', 'имени', 'им', 'г', 'город', 'города']);

/**
 * A Russian query as the list can answer it: English words to look for (`words`), words to compare by sound
 * (`sounds`), and the country when the query names one.
 */
export function translateQuery(q) {
  let folded = ` ${foldText(q)} `;
  const words = [];
  for (const [ru, en] of RU_NAMES) {
    if (folded.includes(` ${ru} `)) {
      folded = folded.replace(` ${ru} `, ' ');
      words.push(...en.split(' '));
    }
  }
  const sounds = [];
  let country = '';
  for (const token of folded.split(' ').filter(Boolean)) {
    if (RU_NOISE.has(token)) continue;
    if (!/[а-я]/.test(token)) {
      words.push(token);
      continue;
    }
    const code = countryOfWord(token);
    if (code && !country) {
      country = code;
      continue;
    }
    const stem = RU_STEMS.find(([ru]) => (WHOLE_STEMS.has(ru) ? token === ru || (token.length <= ru.length + 2 && token.startsWith(ru)) : token.startsWith(ru)));
    if (stem) words.push(stem[1]);
    else sounds.push(latinKey(token));
  }
  return { words: [...new Set(words)], sounds, country };
}

/** One edit apart (a letter replaced, missing or extra) — for names compared by sound. */
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** 2 — the word of the name starts with the typed one (or the other way round, another case); 1 — sounds alike. */
function soundLevel(sound, keys) {
  let best = 0;
  for (const key of keys) {
    if (key.startsWith(sound) || (sound.length >= 5 && key.length >= 4 && sound.startsWith(key))) return 2;
    if (sound.length >= 5 && near(sound, key.slice(0, sound.length))) best = 1;
    else if (sound.length >= 5 && near(sound, key.slice(0, sound.length + 1))) best = Math.max(best, 1);
  }
  return best;
}

function normalize(raw) {
  const seen = new Set();
  const out = [];
  for (const r of raw) {
    if (!r || !r.name) continue;
    const domains = (Array.isArray(r.domains) ? r.domains : []).map(String).filter(Boolean);
    const id = worldId(domains, r.name);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: String(r.name).trim(),
      country: String(r.country || ''),
      countryCode: String(r.alpha_two_code || '').toUpperCase(),
      city: r['state-province'] ? String(r['state-province']) : '',
      domains,
      web: worldWebsite(r),
      key: norm(r.name),
      // The words of the name by sound, for queries typed in Cyrillic
      sounds: norm(r.name).split(' ').filter((w) => w.length >= 3).map(latinKey),
      domainKey: domains.join(' ').toLowerCase(),
    });
  }
  return out;
}

async function readDisk() {
  try {
    const stat = await fs.stat(CACHE_FILE);
    if (Date.now() - stat.mtimeMs > DISK_TTL) return null;
    const raw = JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'));
    return Array.isArray(raw) && raw.length > 1000 ? raw : null;
  } catch {
    return null;
  }
}

async function download() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(SOURCE_URL, { signal: ctrl.signal, headers: { 'user-agent': 'UniRoute/1.0 (university search)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    if (!Array.isArray(raw) || raw.length < 1000) throw new Error('unexpected list format');
    fs.writeFile(CACHE_FILE, JSON.stringify(raw)).catch(() => undefined);
    return raw;
  } finally {
    clearTimeout(timer);
  }
}

/** The normalised list (cached). Throws `upstream` only when there has never been a copy. */
export async function loadWorldList() {
  if (memory && Date.now() - memory.loadedAt < MEMORY_TTL) return memory.items;
  if (!loading) {
    loading = (async () => {
      const raw = (await readDisk()) || (await download());
      memory = { items: normalize(raw), loadedAt: Date.now() };
      return memory.items;
    })()
      .catch((err) => {
        if (memory) return memory.items; // a stale copy is better than nothing
        console.warn('[world] list unavailable:', err?.message || err);
        throw upstream('Список вузов мира сейчас недоступен — попробуйте позже', 'WORLD_UNAVAILABLE');
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

/**
 * Universities whose name (or official domain) matches the query, best matches first: the exact name, then a name
 * that starts with the query, then every word of the query starting a word of the name, then any substring.
 */
export async function searchWorld({ q = '', country = '', limit = 20 } = {}) {
  const items = await loadWorldList();
  if (/[а-яёәғқңөұүһі]/i.test(String(q))) return searchWorldRu(items, { q, country, limit });
  const query = norm(q);
  const allTokens = query.split(' ').filter(Boolean);
  const meaningful = allTokens.filter((tk) => !STOP_WORDS.has(tk));
  const tokens = meaningful.length ? meaningful : allTokens;
  const domainQuery = String(q || '').toLowerCase().trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const code = String(country || '').trim().toUpperCase();
  const pool = code ? items.filter((it) => it.countryCode === code || it.country.toUpperCase() === code) : items;
  if (!tokens.length && !code) return { items: [], total: 0, size: items.length };

  const scored = [];
  for (const it of pool) {
    let score = 0;
    if (!tokens.length) score = 1;
    else if (it.key === query) score = 100;
    else if (it.key.startsWith(query)) score = 80;
    else {
      const words = it.key.split(' ');
      if (tokens.every((tk) => variants(tk).some((v) => words.some((w) => w.startsWith(v))))) score = 60;
      else if (domainQuery.length >= 3 && domainQuery.includes('.') && it.domainKey.includes(domainQuery)) score = 50;
      else if (query.length >= 3 && it.key.includes(query)) score = 40;
    }
    if (score) scored.push([score, it]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name));

  return answer(items, scored, limit);
}

function answer(items, scored, limit) {
  return {
    total: scored.length,
    size: items.length,
    items: scored.slice(0, Math.max(1, Math.min(50, limit))).map(([, it]) => ({
      id: it.id,
      name: it.name,
      country: it.country,
      countryCode: it.countryCode,
      city: it.city,
      domains: it.domains,
      web: it.web,
      inBase: inBaseOf(it.domains, it.countryCode),
    })),
  };
}

/** The same search for a query typed in Russian (see translateQuery). */
function searchWorldRu(items, { q, country, limit, loose = false }) {
  const { words, sounds, country: named } = translateQuery(q);
  const code = String(country || named || '').trim().toUpperCase();
  const pool = code ? items.filter((it) => it.countryCode === code) : items;
  let tokens = words.filter((w) => !STOP_WORDS.has(w));
  // Looking through a whole country, «университет» is not required: the medical school may be an academy there.
  if (loose && tokens.some((tk) => !KIND_WORDS.has(tk))) tokens = tokens.filter((tk) => !KIND_WORDS.has(tk));
  if (!tokens.length && !sounds.length) return code ? answer(items, pool.slice(0, 200).map((it) => [1, it]), limit) : { items: [], total: 0, size: items.length };

  const scored = [];
  for (const it of pool) {
    const nameWords = it.key.split(' ');
    if (!tokens.every((tk) => variants(tk).some((v) => nameWords.some((w) => w.startsWith(v))))) continue;
    let score = 60 + tokens.length;
    let ok = true;
    for (const sound of sounds) {
      const level = soundLevel(sound, it.sounds);
      if (!level) {
        ok = false;
        break;
      }
      score += level === 2 ? 2 : -8;
    }
    if (ok) scored.push([score, it]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name));
  // Few names hold their city: «медицинский университет Бишкек» is then looked for in the city's country.
  const city = tokens.find((tk) => CITY_COUNTRY[tk]);
  if (!scored.length && city && !code && tokens.length + sounds.length > 1) {
    const rest = String(q)
      .split(/\s+/)
      .filter((word) => translateQuery(word).words[0] !== city)
      .join(' ');
    return searchWorldRu(items, { q: rest, country: CITY_COUNTRY[city], limit, loose: true });
  }
  return answer(items, scored, limit);
}
