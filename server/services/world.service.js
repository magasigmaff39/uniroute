// Search in the open world list of universities (Hipo «university-domains-list»: ~10 000 universities of
// ~200 countries with their official domains, MIT licence). The list (≈2 MB) is downloaded once, kept in memory
// for a day and in the system temp folder for a week, so restarts of the dev server and cold starts of the
// function do not download it again. When the source cannot be reached, the last copy keeps working.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { UNIVERSITY_DATABASE } from '../../shared/data/universities/index.js';
import { COUNTRY_RU, worldId, worldWebsite } from '../../shared/logic/world.js';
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
