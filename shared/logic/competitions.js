// Competitions catalogue helpers shared by the server and the browser: the theme chips of the «Куда пойти»
// helper, what a free text is about («люблю собирать роботов» → robotics) and the catalogue search by what
// people really type («векс», «роботы», «соревнования по программированию»).
import { OLYMPIAD_SUBJECTS, OLYMPIAD_CATEGORIES } from '../data/olympiads.js';
import { foldText, searchItems } from './search.js';

/**
 * Theme chips: what a pupil says they like → the catalogue subjects it means. The labels live in the
 * dictionaries (`olympiads.theme.<id>`); the order is the order on the screen.
 */
export const COMPETITION_THEMES = [
  { id: 'robotics', subjects: ['robotics'] },
  { id: 'coding', subjects: ['informatics'] },
  { id: 'math', subjects: ['math'] },
  { id: 'physics', subjects: ['physics', 'astronomy'] },
  { id: 'chem_bio', subjects: ['chemistry', 'biology'] },
  { id: 'engineering', subjects: ['engineering'] },
  { id: 'science', subjects: ['research', 'ecology'] },
  { id: 'languages', subjects: ['english', 'linguistics', 'literature'] },
  { id: 'writing', subjects: ['essay', 'debate'] },
  { id: 'society', subjects: ['history', 'law', 'geography', 'philosophy'] },
  { id: 'business', subjects: ['economics', 'entrepreneurship'] },
  { id: 'creative', subjects: ['arts', 'design'] },
  { id: 'skills', subjects: ['skills'] },
];

const SUBJECT_IDS = new Set(OLYMPIAD_SUBJECTS.map((s) => s.id));

/** Only real subject ids, no repeats — for input that comes from the browser. */
export function cleanSubjects(ids) {
  return [...new Set((Array.isArray(ids) ? ids : []).map(String).filter((id) => SUBJECT_IDS.has(id)))];
}

// A stem at the beginning of a word («робот» → «роботы», «робототехника») or, for short words that are also
// parts of other words («it», «ии», «art»), the whole word. \b does not know Cyrillic, and a lookbehind stops
// this file from loading in Safari older than 16.4 — so the start of a word is «the beginning or a character
// that is not a letter or a digit». The patterns are only tested, never used for positions.
const START = '(?:^|[^\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';
const topic = (id, stems, words = '') => [id, new RegExp(`${START}(?:${stems}${words ? `|(?:${words})${END}` : ''})`, 'iu')];

const TOPICS = [
  topic('robotics', 'робот|robot|лего|lego|ардуино|arduino|дрон|drone|квадрокоптер|мехатрон|mechatron', 'vex|векс|wro|fll|ftc|frc'),
  topic(
    'informatics',
    'программ|информат|информацион|кодинг|coding|code|алгоритм|algorithm|кибер|cyber|хакатон|hack|нейросет|искусственн\\S* интеллект|machine learning|data|анализ\\S* данных|python|питон|scratch|скретч|геймдев|gamedev|разработк\\S* (игр|приложен|сайт)|приложени',
    'it|ит|айти|ии|ai|cs|ctf|scratch|скретч|скрэтч|python|питон|пайтон',
  ),
  topic('math', 'матем|math|алгебр|algebra|геометр|geometr'),
  topic('physics', 'физик|physic'),
  topic('chemistry', 'хими|chemi'),
  topic('biology', 'биолог|biolog|генет|genet|анатом|медицин|medic|нейро|neuro|врач'),
  topic('astronomy', 'астроном|astronom|астрофиз|astrophys|космос|космич|космонавт|ракет|rocket|спутник|satellite|авиац|aerospace', 'space|nasa'),
  topic('engineering', 'инженер|engineer|конструир|техник|электрон|electronic|автомоб|машиностро|механик|mechanic|моделир|авиамодел|изобрет|invent|космос|космич|ракет|rocket|спутник|satellite|авиац|aerospace|cansat', '3d|stem|space'),
  topic('economics', 'эконом|econom|финанс|financ|инвест|invest'),
  topic('entrepreneurship', 'предприним|entrepreneur|стартап|startup|бизнес|business|маркет|market'),
  topic('geography', 'географ|geograph|геолог|geolog|путешеств|туризм|tourism'),
  topic('history', 'истори|histor|археолог'),
  topic('law', 'правов|правовед|юрист|юриспруд|юридич|legal|обществозн|moot|права человека', 'право|права|праву|правом|праве|law'),
  topic('linguistics', 'лингв|linguist|языкозн|иностранн\\S* язык|немецк|французск|китайск|корейск|турецк|испанск|german|french|chinese|язык(?!\\S* программир)'),
  topic('english', 'англ|english'),
  topic('essay', 'эссе|essay|сочинен|writing|письменн|журналист|journalis|блог'),
  topic('debate', 'дебат|debate|модель оон|model un|публичн\\S* выступлен|public speaking|ораторск|политик', 'mun'),
  topic('research', 'научн|исследован|research|scien|лаборатор', 'наука|науки|науку|наукой'),
  topic('design', 'дизайн|design|медиа|media|видео|video|кино|film|мультиплик|анимац|animation|fashion|архитект|architect', 'мода|моды|моду'),
  topic('arts', 'искусств(?!енн)|рисов|рисун|живопис|художе|музык|music|театр|theat|фото|photo|танц|dance|вокал|творч|актёр|актер', 'art|arts|пение'),
  topic('literature', 'литератур|literature|поэзи|стих|казахск\\S* язык|русск\\S* язык|қазақ тіл|әдебиет', 'чтение|чтения'),
  topic('philosophy', 'философ|philosoph|критическ\\S* мышлен|логик|logic'),
  topic('ecology', 'эколог|ecolog|природ|климат|climate|животн|растен|окружающ'),
  topic('skills', 'worldskills|ворлдскил|рабоч\\S* професс|кулинар|повар|сварк|сварщ|парикмах|строител|столяр|электромонтаж|автомехан|швей|кондитер|профессиональн\\S* мастерств|работа\\S* руками'),
];

/**
 * Catalogue subjects a free text names: interests of the profile, a wish typed for the helper, a chat question.
 * @param {string | string[]} texts
 * @returns {string[]}
 */
export function topicsOf(texts) {
  const text = (Array.isArray(texts) ? texts : [texts]).filter(Boolean).join(' ; ');
  if (!text.trim()) return [];
  return TOPICS.filter(([id, re]) => SUBJECT_IDS.has(id) && re.test(text)).map(([id]) => id);
}

const CHILD = 'сыну|сын|дочери|дочке|дочь|дочка|реб[её]нку|реб[её]нок|мальчику|мальчик|девочке|девочка|брату|сестре|внуку|внучке';
const WHOSE = `(?:мне|ему|ей|нам|${CHILD}|возраст\\S*|ученик\\S*|школьник\\S*)`;
const GRADE_RE = [/(?:^|\D)(1[0-2]|[1-9])\s*[-–]?\s*(?:й|го|м|ом|ый|ой|ти|ші|шы|th|st|nd|rd)?\s*(?:класс|кл\.|сынып|grade)/u, /grade\s*(1[0-2]|[1-9])(?!\d)/u];
const AGE_RE = [
  new RegExp(`${WHOSE}\\s+(\\d{1,2})\\s*(?:лет|года|год)`, 'u'),
  new RegExp(`(?:^|\\D)(\\d{1,2})\\s*(?:лет|года|год)\\s+(?:${CHILD})(?![а-яё])`, 'u'),
  /(?:^|\D)(\d{1,2})\s*[-–]?\s*летн/u,
  /(?:^|\D)(\d{1,2})\s*жас(?:та|ар|қа)/u,
  /(?:^|\D)(\d{1,2})[-\s]years?[-\s]old/u,
  /(?:^|\D)(\d{1,2})\s?y\.?\s?o\.?(?![a-z])/u,
  /\baged?\s+(\d{1,2})(?!\d)/u,
  // "my son is 9", "she's 10", "I am 12" — but not "is 9th", "is 10 minutes late", "is 5%".
  /\b(?:son|daughter|child|kid|boy|girl|brother|sister|he|she|i)(?:\s+is|\s+am|['’]s|['’]m)\s+(\d{1,2})(?![\d%])(?!\s*(?:th|st|nd|rd|%|min|hour|day|week|month|time|grade|class))/u,
];

/**
 * The class a text is about: «для 5 класса», «7-сынып», «grade 9» — or an age said about a child («сыну 10 лет»,
 * «10-летний» → the 4th class). `null` when the text names neither.
 * @param {string} text
 * @returns {number | null}
 */
export function gradeFromText(text) {
  const s = String(text || '').toLowerCase();
  for (const re of GRADE_RE) {
    const m = re.exec(s);
    if (m) return Number(m[1]);
  }
  for (const re of AGE_RE) {
    const age = Number(re.exec(s)?.[1]);
    if (age >= 6 && age <= 18) return Math.max(1, Math.min(12, age - 6));
  }
  return null;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

/** How people also name a subject when they search («роботы», «кодинг», «айти»). */
const SUBJECT_KEYWORDS = {
  robotics: 'робот роботы robot robots лего lego дроны',
  informatics: 'программирование кодинг coding айти it информатика алгоритмы хакатон искусственный интеллект ai кибербезопасность',
  math: 'математика math алгебра геометрия',
  physics: 'физика physics',
  chemistry: 'химия chemistry',
  biology: 'биология biology медицина',
  astronomy: 'астрономия космос astronomy space',
  engineering: 'инженерия техника конструирование космос авиация engineering stem',
  economics: 'экономика финансы economics finance',
  entrepreneurship: 'бизнес предпринимательство стартап business startup',
  geography: 'география geography',
  history: 'история history',
  law: 'право юрист law',
  linguistics: 'языки лингвистика languages',
  english: 'английский english',
  essay: 'эссе сочинение essay writing',
  debate: 'дебаты debate модель оон mun',
  research: 'наука научный проект исследование science research',
  design: 'дизайн медиа видео design media',
  arts: 'искусство музыка рисование фото art music',
  literature: 'литература казахский русский язык literature',
  philosophy: 'философия логика philosophy',
  ecology: 'экология природа ecology',
  skills: 'профессиональное мастерство рабочие профессии worldskills',
};

const SUBJECT_LABEL = new Map(OLYMPIAD_SUBJECTS.map((s) => [s.id, s.label]));
const subjectWords = (id) => `${SUBJECT_LABEL.get(id) || ''} ${SUBJECT_KEYWORDS[id] || ''}`;

/** @param {import('../data/olympiads').Olympiad} o */
export function competitionFields(o) {
  const [main, ...rest] = o.subjects;
  return [
    { text: o.shortName, weight: 3 },
    { text: o.name, weight: 3 },
    { text: o.nameEn, weight: 3 },
    ...(o.aliases || []).map((text) => ({ text, weight: 3 })),
    // The first subject is what the competition is about; the others are side themes (robotics at a science fair).
    { text: main ? subjectWords(main) : '', weight: 2.6 },
    { text: rest.map(subjectWords).join(' '), weight: 2 },
    { text: OLYMPIAD_CATEGORIES[o.category] || '', weight: 1.5 },
    { text: o.organizer, weight: 1.5 },
    { text: o.description, weight: 1 },
  ];
}

// Words that say «a competition» and little words between: they must not hide an entry that lacks them
// («соревнования по робототехнике» is a search for robotics).
const FILLER = new Set(['по', 'для', 'с', 'к', 'от', 'до', 'о', 'об', 'у', 'за', 'из', 'или', 'the', 'of', 'for', 'in', 'on', 'and', 'or', 'to', 'a', 'мне', 'хочу', 'какие', 'есть'].map(foldText));
const GENERIC_STEMS = ['олимпиад', 'конкурс', 'соревнован', 'сорев', 'турнир', 'чемпионат', 'competit', 'contest', 'olympiad', 'tournament', 'championship', 'жарыс', 'баикау', 'саис'];

/** The query without the words every competition answers to; the query itself when nothing else is left. */
function meaningfulQuery(query) {
  const words = foldText(query).split(' ').filter(Boolean);
  const kept = words.filter((w) => !FILLER.has(w) && !GENERIC_STEMS.some((g) => w.startsWith(g)));
  return (kept.length ? kept : words).join(' ');
}

/**
 * Competitions that match the query, best first; the list as it is for an empty query.
 * @template T
 * @param {T[]} list
 * @param {string} query
 * @param {{ limit?: number }} [options]
 * @returns {T[]}
 */
export function searchCompetitions(list, query, options) {
  const q = meaningfulQuery(query || '');
  if (!q) return list.slice(0, options?.limit ?? Infinity);
  // Equal matches keep the order of the list, so the easier to enter goes first: a pupil who types
  // «программирование» should meet Bebras before the national team of the IOI.
  const easiestFirst = [...list].sort((a, b) => a.difficulty - b.difficulty);
  return searchItems(easiestFirst, q, competitionFields, options);
}
