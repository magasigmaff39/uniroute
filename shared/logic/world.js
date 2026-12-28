// Universities of the open world list (Hipo «university-domains-list», ~10 000 records) inside the app.
// The list knows only the name, the country and the official domain, so a record built from it carries no
// requirements, prices or dates: `dataLevel: 'world'` tells every screen not to estimate chances or grants
// for it and to send the applicant to the official site instead. Shared by the backend (search) and the
// frontend (the applicant's own list).

/** Country names of the knowledge base (Russian) for the ISO codes of the world list. */
export const COUNTRY_RU = {
  KZ: 'Казахстан', KG: 'Кыргызстан', UZ: 'Узбекистан', TJ: 'Таджикистан', TM: 'Туркменистан', AZ: 'Азербайджан', GE: 'Грузия', AM: 'Армения', MN: 'Монголия',
  RU: 'Россия', BY: 'Беларусь', UA: 'Украина', MD: 'Молдова',
  US: 'США', CA: 'Канада', MX: 'Мексика', BR: 'Бразилия', AR: 'Аргентина', CL: 'Чили', CO: 'Колумбия', PE: 'Перу',
  CN: 'Китай', HK: 'Гонконг (КНР)', MO: 'Макао (КНР)', TW: 'Тайвань', KR: 'Южная Корея', JP: 'Япония', SG: 'Сингапур', MY: 'Малайзия', TH: 'Таиланд', VN: 'Вьетнам', ID: 'Индонезия', PH: 'Филиппины', IN: 'Индия', PK: 'Пакистан', BD: 'Бангладеш', LK: 'Шри-Ланка', NP: 'Непал',
  TR: 'Турция', AE: 'ОАЭ', SA: 'Саудовская Аравия', QA: 'Катар', KW: 'Кувейт', BH: 'Бахрейн', OM: 'Оман', JO: 'Иордания', LB: 'Ливан', IL: 'Израиль', IR: 'Иран', IQ: 'Ирак',
  AU: 'Австралия', NZ: 'Новая Зеландия',
  GB: 'Великобритания', IE: 'Ирландия', DE: 'Германия', AT: 'Австрия', CH: 'Швейцария', FR: 'Франция', BE: 'Бельгия', NL: 'Нидерланды', LU: 'Люксембург', IT: 'Италия', ES: 'Испания', PT: 'Португалия', GR: 'Греция', CY: 'Кипр', MT: 'Мальта',
  CZ: 'Чехия', SK: 'Словакия', PL: 'Польша', HU: 'Венгрия', SI: 'Словения', HR: 'Хорватия', RS: 'Сербия', BA: 'Босния и Герцеговина', ME: 'Черногория', MK: 'Северная Македония', AL: 'Албания', RO: 'Румыния', BG: 'Болгария',
  SE: 'Швеция', NO: 'Норвегия', FI: 'Финляндия', DK: 'Дания', IS: 'Исландия', EE: 'Эстония', LV: 'Латвия', LT: 'Литва',
  EG: 'Египет', MA: 'Марокко', TN: 'Тунис', ZA: 'ЮАР', NG: 'Нигерия', KE: 'Кения',
};

const AMERICAS = new Set('US CA MX GT BZ SV HN NI CR PA CU DO HT JM TT BS BB PR AG DM GD KN LC VC CO VE GY SR EC PE BO BR PY UY AR CL'.split(' '));
const EUROPE = new Set('AL AD AT BY BE BA BG HR CY CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA FO GI'.split(' '));
const AFRICA = new Set('DZ AO BJ BW BF BI CM CV CF TD KM CD CG CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW'.split(' '));

/**
 * The app has four macro-regions. The world list is mapped onto them: Kazakhstan; the Americas → «США / Канада»;
 * Europe and Africa → «Европа»; Asia, the Middle East and Oceania → «Азия». The country itself is always shown.
 */
export function worldRegion(code) {
  const c = String(code || '').toUpperCase();
  if (c === 'KZ') return 'kazakhstan';
  if (AMERICAS.has(c)) return 'usa_canada';
  if (EUROPE.has(c) || AFRICA.has(c)) return 'europe';
  return 'asia';
}

/** Flag emoji of an ISO 3166-1 alpha-2 code («🌐» when the code is missing). */
export function flagOf(code) {
  const c = String(code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return '🌐';
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** Stable id of a world-list university: its main domain (the same on the server and in the browser). */
export function worldId(domains, name) {
  const base = String((domains && domains[0]) || name || '')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `w_${base}`.slice(0, 80);
}

/** Website of a world-list record: its first web page, or its first domain as https. */
export function worldWebsite(entry) {
  const page = (entry.web_pages || entry.webPages || [])[0] || entry.web;
  if (page) return String(page).replace(/^http:\/\//, 'https://');
  const domain = (entry.domains || [])[0];
  return domain ? `https://${domain}/` : '';
}

const CATEGORY_LOGO = { university: '🎓', college: '🛠️', school: '🏫' };

/**
 * An institution the applicant typed in by hand, because neither the base nor the world list has it (a regional
 * college, an ordinary school, a new university). It is kept like a world-list record — the name, the kind, the
 * country, the city and the site when known — and goes through the same code paths: no chance, no invented figures.
 */
export function manualInstitution({ name, category, countryCode, city, web }) {
  const code = String(countryCode || '').toUpperCase();
  const slug = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-zа-яёәғқңөұүһі0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const site = String(web || '').trim();
  const url = site ? (/^https?:\/\//i.test(site) ? site : `https://${site}`) : '';
  let domain = '';
  try {
    domain = url ? new URL(url).hostname.replace(/^www\./, '') : '';
  } catch {
    domain = '';
  }
  return {
    id: `w_custom-${slug || 'x'}-${Date.now().toString(36)}`.slice(0, 80),
    name: String(name || '').trim().slice(0, 160),
    country: COUNTRY_RU[code] || '',
    countryCode: code,
    city: String(city || '').trim().slice(0, 80),
    domains: domain ? [domain] : [],
    web: domain ? url : '',
    category: ['university', 'college', 'school'].includes(category) ? category : 'university',
    manual: true,
  };
}

/**
 * A full University record from a world-list entry (or from one the applicant added by hand). Requirements, prices
 * and dates are unknown and left empty on purpose; screens check `dataLevel === 'world'` instead of estimating
 * anything from them.
 */
export function buildWorldUniversity(entry) {
  const code = String(entry.countryCode || '').toUpperCase();
  const website = entry.web || worldWebsite(entry);
  const category = ['college', 'school'].includes(entry.category) ? entry.category : 'university';
  return {
    id: entry.id,
    name: entry.name,
    nativeName: entry.name,
    shortName: entry.name,
    city: entry.city || '',
    country: COUNTRY_RU[code] || entry.country || '',
    flag: flagOf(code),
    region: worldRegion(code),
    category,
    ...(entry.manual ? { manual: true } : {}),
    description: '',
    logo: CATEGORY_LOGO[category],
    coverImage: '',
    flagshipPrograms: [],
    supportedMajors: [],
    tuitionUSDPerYear: 0,
    livingCostUSDPerYear: 0,
    hasFullGrantOrScholarship: false,
    scholarshipName: '',
    scholarshipDescription: '',
    financialAidType: 'merit',
    minGpa: 0,
    minIelts: 0,
    acceptanceRate: '',
    admissionRequirements: [],
    requiredDocuments: [],
    regularDeadline: '',
    officialPortalUrl: website,
    links: { website, admissions: website },
    fitTier: 'Target',
    matchScore: 0,
    whyItFits: '',
    advantages: [],
    cautions: [],
    isDemoVerified: false,
    dataLevel: 'world',
  };
}

export const isWorldUniversity = (u) => Boolean(u && u.dataLevel === 'world');
