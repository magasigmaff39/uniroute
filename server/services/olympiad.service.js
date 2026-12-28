// Olympiad & competition catalogue: search, filters and a deterministic recommender that ranks
// competitions for a specific applicant (subjects, grade, target majors/regions, current level, interests)
// and for what they ask the «Куда пойти» helper: a theme, a class, their experience, a wish in their own words.
import { OLYMPIAD_DATABASE, OLYMPIAD_BY_ID, OLYMPIAD_SUBJECTS } from '../../shared/data/olympiads.js';
import { PROFESSION_BY_ID, SPHERE_BY_ID, ownSubjectsOf } from '../../shared/data/professions.js';
import { cleanSubjects, topicsOf, searchCompetitions } from '../../shared/logic/competitions.js';
import { foldText } from '../../shared/logic/search.js';

const SUBJECT_ALIASES = {
  math: ['матем', 'math', 'математика', 'алгебра', 'геометр'],
  physics: ['физик', 'physics'],
  informatics: ['информат', 'програм', 'informatics', 'computer', 'it', 'cs', 'coding'],
  chemistry: ['хим', 'chem'],
  biology: ['биол', 'biolog', 'bio'],
  astronomy: ['астроном', 'astro'],
  economics: ['эконом', 'econom', 'финанс', 'business', 'бизнес'],
  geography: ['геогр', 'geograph'],
  history: ['истор', 'history', 'право', 'law'],
  linguistics: ['лингв', 'linguist', 'язык', 'language', 'казахск', 'русск'],
  english: ['англ', 'english'],
  essay: ['эссе', 'essay', 'литерат', 'writing'],
  debate: ['дебат', 'debate', 'speaking', 'mun'],
  robotics: ['робот', 'robot'],
  research: ['исслед', 'research', 'проект', 'science'],
  entrepreneurship: ['предприним', 'startup', 'стартап', 'entrepreneur'],
  design: ['дизайн', 'design', 'медиа', 'media', 'video', 'видео'],
  literature: ['литерат', 'literature', 'әдебиет', 'казахск', 'русск', 'қазақ тілі'],
  philosophy: ['филос', 'philos', 'критическ'],
  law: ['право', 'права', 'правов', 'law', 'обществ', 'құқық'],
  arts: ['искусств', 'музык', 'творч', 'рисов', 'живопис', 'фото', 'өнер', 'music', 'arts', 'art'],
  ecology: ['эколог', 'ecolog'],
};

// A short Latin alias («it», «cs», «art») is a word of its own: inside «physics» or «literature» it means nothing.
const SHORT_ALIAS = /^[a-z]{1,3}$/;
const hasAlias = (text, alias) => (SHORT_ALIAS.test(alias) ? new RegExp(`(^|[^a-z])${alias}([^a-z]|$)`).test(text) : text.includes(alias));

/** Map free-form school subject names ("Математика", "Physics") to catalogue subject ids. */
export function normalizeSubjects(names = []) {
  const out = new Set();
  for (const raw of names) {
    const s = String(raw || '').toLowerCase();
    for (const [id, aliases] of Object.entries(SUBJECT_ALIASES)) {
      if (aliases.some((a) => hasAlias(s, a))) out.add(id);
    }
  }
  return [...out];
}

/** Competition subjects of a sphere — used whole when the applicant named the sphere and no profession of it. */
const SPHERE_SUBJECTS = {
  medicine: ['biology', 'chemistry'],
  bio_chem: ['biology', 'chemistry', 'ecology'],
  math_physics: ['math', 'physics', 'astronomy', 'geography'],
  it: ['informatics', 'math'],
  engineering: ['physics', 'math', 'robotics', 'engineering'],
  economics: ['economics', 'entrepreneurship', 'math'],
  law: ['law', 'history', 'debate'],
  international: ['english', 'linguistics', 'debate', 'history'],
  humanities: ['history', 'philosophy', 'literature', 'essay'],
  education: ['literature', 'history', 'biology', 'geography'],
  creative: ['arts', 'design', 'literature'],
  agro: ['biology', 'chemistry', 'ecology'],
  service: ['geography', 'english'],
  trades: ['skills'],
};

/** What a sphere adds to the exam subjects of its professions: no school subject is called «дебаты» or «дизайн». */
const SPHERE_THEMES = {
  bio_chem: ['ecology'],
  agro: ['ecology'],
  engineering: ['robotics', 'engineering'],
  economics: ['economics', 'entrepreneurship'],
  law: ['law', 'debate'],
  international: ['debate', 'linguistics'],
  humanities: ['essay', 'philosophy'],
  creative: ['arts', 'design'],
};

/** Professions whose competitions are not told by the exam pair or the sphere (a creative exam, a narrow field). */
const PROFESSION_SUBJECTS = {
  architect: ['arts', 'design', 'math', 'physics'],
  designer: ['design', 'arts'],
  film: ['design', 'arts'],
  artist: ['arts', 'design'],
  musician: ['arts'],
  actor: ['arts', 'literature'],
  journalist: ['essay', 'literature', 'debate', 'design'],
  teacher_arts: ['arts'],
  teacher_pe: [],
  sport: [],
  emergency: ['physics', 'math'],
};

/**
 * Competition subjects behind the chosen direction. A profession names its own exam subjects plus the themes of
 * its sphere; a sphere chosen without a profession — its whole list. A college speciality (cook, welder) has no
 * school olympiad: its competitions are the championships of professional skills.
 */
export function directionSubjects(profile) {
  const out = new Set();
  const professions = (profile?.targetProfessions || []).map((id) => PROFESSION_BY_ID.get(id)).filter(Boolean);
  const named = new Set(professions.map((p) => p.sphere));
  for (const p of professions) {
    if (PROFESSION_SUBJECTS[p.id]) PROFESSION_SUBJECTS[p.id].forEach((s) => out.add(s));
    else if (p.collegeOnly) out.add('skills');
    else {
      const own = normalizeSubjects(ownSubjectsOf(p.id));
      (own.length ? [...own, ...(SPHERE_THEMES[p.sphere] || [])] : SPHERE_SUBJECTS[p.sphere] || []).forEach((s) => out.add(s));
    }
  }
  for (const id of profile?.targetSpheres || []) {
    if (SPHERE_BY_ID.has(id) && !named.has(id)) (SPHERE_SUBJECTS[id] || []).forEach((s) => out.add(s));
  }
  return [...out];
}

/** What the applicant wrote about themselves — interests, skills, activities — as catalogue subjects. */
export function interestSubjects(profile) {
  return topicsOf([...(profile?.interests || []), ...(profile?.skills || []), ...(profile?.extracurriculars || [])]);
}

const GRADE_TO_NUMBER = { grade_7: 7, grade_8: 8, grade_9: 9, grade_10: 10, grade_11: 11, grade_12: 12, college: 12, gap_year: 12 };
const LEVELS = ['none', 'school', 'city', 'republican', 'international'];
const LEVEL_RANK = { none: 0, school: 1, city: 2, republican: 4, international: 5 };
const OLY_LEVEL_RANK = { school: 1, city: 2, regional: 3, republican: 4, international: 5 };
const REGION_KEY = { kazakhstan: 'kazakhstan', usa_canada: 'usa', europe: 'europe', asia: 'asia' };

/**
 * A place won by selection into a national team rather than by signing up. A record says so with `entry`;
 * the older ones are told by their kind — an in-person international subject olympiad.
 */
const bySelection = (o) => (o.entry ? o.entry === 'team' : o.category === 'olympiad' && o.level === 'international' && !o.online);

/** Can a pupil of this class enter? A college championship is for college students only. */
function eligible(o, gradeNum, college) {
  if (o.audience === 'college') return college;
  return o.grades.includes(gradeNum) || (gradeNum >= 12 && o.grades.includes(11));
}

export function searchOlympiads({ q, subject, category, level, region, grade, major, online, limit = 100 } = {}) {
  const list = OLYMPIAD_DATABASE.filter((o) => {
    if (subject && !o.subjects.includes(subject)) return false;
    if (category && o.category !== category) return false;
    if (level && o.level !== level) return false;
    if (region && o.region !== region) return false;
    if (grade && !o.grades.includes(Number(grade))) return false;
    if (major && !o.majors.includes(major)) return false;
    if (online !== undefined && online !== null && o.online !== online) return false;
    return true;
  });
  return searchCompetitions(list, q || '', { limit });
}

export function getOlympiad(id) {
  return OLYMPIAD_BY_ID.get(id) || null;
}

const NAME_INDEX = OLYMPIAD_DATABASE.map((o) => ({ o, names: [o.shortName, o.nameEn, o.name, ...(o.aliases || [])].map(foldText).filter((n) => n.length >= 3) }));

/** Competitions a text calls by name («что такое VEX?», «стоит ли идти на Кенгуру») — whole names only. */
export function mentionedCompetitions(text) {
  const folded = ` ${foldText(text)} `;
  return NAME_INDEX.filter(({ names }) => names.some((n) => folded.includes(` ${n} `))).map(({ o }) => o);
}

/** What a wish in the pupil's own words asks besides a theme: «онлайн», «в команде», «бесплатно». */
export function wishesOf(note) {
  const s = String(note || '').toLowerCase();
  return {
    online: /онлайн|online|дистанц|из дома|қашықтан/.test(s),
    team: /команд|team|с друзьями|вместе с|топпен/.test(s),
    solo: /индивидуальн|самостоятельн|без команды|в одиночку|solo|individual|жеке/.test(s),
    free: /бесплатн|без взнос|без оплат|free|тегін/.test(s),
    abroad: /за границ|за рубеж|международн|abroad|international|халықаралық|шетел/.test(s),
  };
}

/**
 * What the pupil asked the helper, cleaned for the recommender: themes (catalogue subjects), the class the
 * advice is for, their experience and the wish in their own words. Everything is optional.
 */
export function sanitizeAsk(raw) {
  const ask = raw && typeof raw === 'object' ? raw : {};
  const note = typeof ask.note === 'string' ? ask.note.trim().slice(0, 500) : '';
  const college = ask.grade === 'college';
  const gradeNum = Number(ask.grade);
  return {
    focus: cleanSubjects(ask.focus).slice(0, 8),
    grade: college ? 12 : Number.isInteger(gradeNum) && gradeNum >= 1 && gradeNum <= 12 ? gradeNum : null,
    college,
    level: LEVELS.includes(ask.level) ? ask.level : null,
    note,
  };
}

/** The options of the recommender for a cleaned ask: the themes of the chips plus the ones the note names. */
export function askOptions(ask) {
  if (!ask) return {};
  return { focus: [...new Set([...ask.focus, ...topicsOf(ask.note)])], grade: ask.grade, college: ask.college, level: ask.level, wishes: wishesOf(ask.note), named: mentionedCompetitions(ask.note).map((o) => o.id) };
}

/**
 * Rank competitions for an applicant. Returns items with `fit` (0-100), `reasons`, and the next
 * relevant month so the frontend can build a calendar. `focus` — themes the pupil asked about: competitions
 * on them come first; `grade`, `college` and `level` replace the ones of the profile (a parent choosing for a
 * younger child); `wishes` — see `wishesOf`; `named` — ids of competitions the pupil called by name.
 */
export function recommendOlympiads(profile, { limit = 12, now = new Date(), focus = [], grade = null, college = null, level = null, wishes = null, named = [] } = {}) {
  const gradeNum = grade || GRADE_TO_NUMBER[profile?.grade] || 11;
  const inCollege = college ?? (!grade && profile?.grade === 'college');
  const subjects = new Set(normalizeSubjects(profile?.profileSubjects || []));
  // Most applicants name a profession and no exam subjects: the direction tells the subjects for them.
  const direction = new Set(directionSubjects(profile));
  const interests = new Set(interestSubjects(profile));
  const wanted = new Set(cleanSubjects(focus));
  const namedIds = new Set(named);
  const majors = new Set(profile?.targetMajors || []);
  const regions = (profile?.targetRegions || []).map((r) => REGION_KEY[r]).filter(Boolean);
  const currentLevel = LEVEL_RANK[level || profile?.olympiadLevel] ?? 0;
  const month = now.getMonth() + 1;

  const scored = OLYMPIAD_DATABASE.map((o) => {
    let fit = 10;
    const reasons = [];
    if (!eligible(o, gradeNum, inCollege)) return null; // not eligible by grade

    const focusHits = o.subjects.filter((s) => wanted.has(s));
    if (wanted.size) {
      if (focusHits.length) {
        // The first subject is what a competition is about; the others it only touches — so a maths olympiad
        // stands above a project fair that also takes maths projects.
        fit += wanted.has(o.subjects[0]) ? 32 : 26;
        reasons.push(`По теме, которую вы выбрали: ${focusHits.map(labelSubject).join(', ')}`);
      } else fit -= 20;
    }
    const subjHits = o.subjects.filter((s) => subjects.has(s));
    const dirHits = subjHits.length ? [] : o.subjects.filter((s) => direction.has(s));
    if (subjHits.length) {
      fit += 20;
      reasons.push(`Совпадает с профильными предметами: ${subjHits.map(labelSubject).join(', ')}`);
    } else if (dirHits.length) {
      fit += 18;
      reasons.push(`Подходит к вашему направлению: ${dirHits.map(labelSubject).join(', ')}`);
    }
    const interestHits = o.subjects.filter((s) => interests.has(s) && !subjHits.includes(s) && !dirHits.includes(s));
    if (interestHits.length) {
      fit += 8;
      if (!focusHits.length) reasons.push(`Совпадает с вашими интересами: ${interestHits.map(labelSubject).join(', ')}`);
    }
    const majorHits = o.majors.filter((m) => majors.has(m));
    if (majorHits.length) {
      fit += 15;
      reasons.push('Прямо относится к выбранному направлению обучения');
    }
    if (regions.length) {
      const rec = Math.max(...regions.map((r) => o.recognition[r] || 0));
      fit += rec * 3;
      if (rec >= 4) reasons.push(`Высоко ценится приёмными комиссиями целевого региона (${rec}/5)`);
    } else {
      fit += Math.max(...Object.values(o.recognition)) * 2;
    }
    // Level progression: recommend one step above current, penalise huge jumps and steps back.
    const oRank = OLY_LEVEL_RANK[o.level] || 3;
    const delta = oRank - currentLevel;
    if (delta === 1 || delta === 0) {
      fit += 10;
      reasons.push('Следующая логичная ступень относительно текущего уровня');
    } else if (delta >= 3 && o.category === 'olympiad' && !o.online && o.entry !== 'open' && o.difficulty >= 4) {
      // Only the hard ones: a national contest for the 2nd–8th classes starts at one's own school and needs no
      // years of training, whatever its level is called.
      fit -= 15;
      reasons.push('Требует нескольких лет подготовки — планируйте как долгосрочную цель');
    }
    // A first competition should not need a year of training.
    if (currentLevel <= 1 && o.difficulty <= 2) {
      fit += 8;
      reasons.push('Подходит для первого участия — долгая подготовка не нужна');
    }
    if (o.fromKazakhstan?.how === 'national') {
      fit += 5;
      reasons.push('Отборочный этап проходит в Казахстане');
    } else if (o.fromKazakhstan?.how === 'abroad') {
      fit -= 4;
    }
    if (o.online || o.region === 'online') {
      fit += 3;
      reasons.push('Доступно онлайн — не зависит от школы и города');
    }
    const free = o.cost.startsWith('бесплатно') || o.cost.startsWith('за счёт');
    if (free) fit += 2;
    if (wishes?.online) fit += o.online ? 8 : -6;
    if (wishes?.team && o.format === 'team') fit += 6;
    if (wishes?.solo && o.format === 'individual') fit += 6;
    if (wishes?.free) fit += free ? 6 : -4;
    if (wishes?.abroad && o.level === 'international') fit += 5;
    if (profile?.budgetTier === 'grant_only' && o.benefits.some((b) => /грант/i.test(b))) {
      fit += 6;
      reasons.push('Победа даёт грант — важно при бюджете «только грант»');
    }
    // Timing: how soon the next active month is.
    const nextIn = nextActiveMonth(o.monthsActive, month);
    if (nextIn <= 1) {
      fit += 5;
      reasons.push('Сезон идёт сейчас — проверьте сроки регистрации на сайте');
    } else if (nextIn <= 3) fit += 2;

    // «Хочу на соревнования вроде VEX»: what the pupil named themselves goes first.
    if (namedIds.has(o.id)) {
      fit += 14;
      reasons.unshift('Вы сами назвали это соревнование');
    }
    // Open to a part of pupils only — the profile does not say whether this pupil is one of them, so the
    // restriction is the first thing to read and the competition does not lead a general list.
    if (o.onlyFor) {
      fit -= 6;
      reasons.unshift(o.onlyFor);
    }

    return { olympiad: o, score: fit, fit: shownFit(fit), reasons: reasons.slice(0, 4), nextActiveInMonths: nextIn, onTopic: focusHits.length > 0 || namedIds.has(o.id) };
  }).filter(Boolean);

  // What was asked about comes first, whatever else the profile says; then by the whole score, not by the
  // percent shown — the percent is rounded and capped, the order must not be.
  scored.sort((a, b) => Number(b.onTopic) - Number(a.onTopic) || b.score - a.score || a.nextActiveInMonths - b.nextActiveInMonths);
  return scored.slice(0, limit).map(({ score: _score, ...rec }) => rec);
}

/**
 * The percent on the card. The score as it is up to 80; the part above is squeezed into 80–98, so that a pupil
 * whose profile matches a whole theme still sees which competition fits better instead of a column of «98%».
 */
function shownFit(score) {
  return Math.max(5, Math.min(98, Math.round(score <= 80 ? score : 80 + (score - 80) * 0.3)));
}

function nextActiveMonth(months, current) {
  if (!months?.length) return 12;
  let best = 12;
  for (const m of months) {
    const d = (m - current + 12) % 12;
    if (d < best) best = d;
  }
  return best;
}

export function labelSubject(id) {
  return OLYMPIAD_SUBJECTS.find((s) => s.id === id)?.label || id;
}

/** 12-month plan: which competitions to register for in which month. */
export function buildOlympiadCalendar(recommendations, { now = new Date() } = {}) {
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const byMonth = new Map();
  for (let i = 0; i < 12; i++) {
    const m = ((month - 1 + i) % 12) + 1;
    const y = year + Math.floor((month - 1 + i) / 12);
    byMonth.set(`${y}-${String(m).padStart(2, '0')}`, []);
  }
  for (const rec of recommendations) {
    const o = rec.olympiad;
    for (const key of byMonth.keys()) {
      const m = Number(key.slice(5));
      if (o.monthsActive.includes(m) && !byMonth.get(key).some((x) => x.id === o.id)) {
        const isFirst = !o.monthsActive.includes(((m - 2 + 12) % 12) + 1);
        byMonth.get(key).push({ id: o.id, shortName: o.shortName, phase: isFirst ? 'registration' : 'active', url: o.officialUrl });
      }
    }
  }
  return [...byMonth].map(([month, items]) => ({ month, items }));
}

// ---------------------------------------------------------------------------
// «Куда пойти»: the advice without a language model
// ---------------------------------------------------------------------------

/**
 * Where a competition stands on the pupil's way: `start` — one can enter this school year without experience,
 * `next` — the level after the first experience, `goal` — a place won by selection, a target for a year or two.
 */
export function stageOf(o, levelId = 'none') {
  const current = LEVEL_RANK[levelId] ?? 0;
  if ((bySelection(o) || o.difficulty >= 5) && current < 4) return 'goal';
  if (o.difficulty <= 3 || current >= (OLY_LEVEL_RANK[o.level] || 3) - 1) return 'start';
  return 'next';
}

const MONTHS = {
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  kk: ['Қаңтар', 'Ақпан', 'Наурыз', 'Сәуір', 'Мамыр', 'Маусым', 'Шілде', 'Тамыз', 'Қыркүйек', 'Қазан', 'Қараша', 'Желтоқсан'],
};

const ADVICE_TEXT = {
  ru: {
    none: 'Для этого класса и темы в каталоге пока нет соревнований. Снимите тему или выберите другой класс.',
    headlineStart: (name, about) => `Начните с «${name}»${about ? ` — ${about}` : ''}.`,
    headlineGoal: (name) => `Стартовых соревнований по этой теме для вашего класса мало — держите целью «${name}» и начните готовиться заранее.`,
    looked: (grade, themes, level) => `Подбор сделан для ${grade}${themes ? ` по темам: ${themes}` : ' по вашей анкете'}; опыт — ${level}.`,
    grade: (n) => `${n} класса`,
    college: 'студента колледжа',
    level: { none: 'пока без участия', school: 'школьный этап', city: 'город или область', republican: 'республика', international: 'международный уровень' },
    starts: (names) => `Начать можно уже в этом учебном году: ${names}.`,
    nexts: (names) => `Следующий шаг после первого опыта — ${names}.`,
    goals: (names) => `Цель на год-два — ${names}: туда попадают через отбор.`,
    stepSite: (name, reg) => `Откройте сайт «${name}» и проверьте условия этого сезона. Регистрация: ${reg}.`,
    stepTeam: 'Соберите команду и найдите взрослого наставника — спросите в школе или в кружке вашего города.',
    stepSolo: 'Найдите задания прошлых лет на официальном сайте и занимайтесь по 2–3 часа в неделю.',
    stepTask: 'Добавьте регистрацию в «Задачи» — срок появится в вашем календаре.',
    target: { start: 'Первое участие и опыт', next: 'Пройти в следующий этап', goal: 'Цель на 1–2 года' },
    fromKz: 'Из Казахстана',
    registration: 'регистрация',
    warnExam: 'В выпускном классе главное — экзамены: оставьте одно-два соревнования, которые дают больше всего для поступления.',
    warnPaid: 'Часть соревнований платные или проходят в другой стране — заранее уточните взносы и расходы на поездку.',
    warnTeam: 'Командным соревнованиям нужны взрослый наставник и оборудование — начните поиск за 2–3 месяца до регистрации.',
    warnDates: 'Даты в каталоге — ориентир по прошлым сезонам. Перед регистрацией сверяйте их на официальном сайте.',
  },
  en: {
    none: 'The catalogue has no competitions for this grade and theme yet. Clear the theme or choose another grade.',
    headlineStart: (name) => `Start with “${name}”.`,
    headlineGoal: (name) => `There are few entry-level competitions on this theme for your grade — keep “${name}” as the goal and start preparing early.`,
    looked: (grade, themes, level) => `Picked for ${grade}${themes ? `, themes: ${themes}` : ', by your profile'}; experience — ${level}.`,
    grade: (n) => `grade ${n}`,
    college: 'a college student',
    level: { none: 'no competitions yet', school: 'school stage', city: 'city or region', republican: 'national', international: 'international' },
    starts: (names) => `You can start this school year: ${names}.`,
    nexts: (names) => `The next step after the first experience — ${names}.`,
    goals: (names) => `A goal for a year or two — ${names}: places are won by selection.`,
    stepSite: (name, reg) => `Open the site of “${name}” and check this season's rules. Registration: ${reg}.`,
    stepTeam: 'Gather a team and find an adult mentor — ask at school or at a club in your city.',
    stepSolo: 'Find past papers on the official site and practise 2–3 hours a week.',
    stepTask: 'Add the registration to “Tasks” — the date will appear in your calendar.',
    target: { start: 'First participation and experience', next: 'Reach the next stage', goal: 'A goal for 1–2 years' },
    fromKz: 'From Kazakhstan',
    registration: 'registration',
    warnExam: 'In the final grade exams come first: keep one or two competitions that give the most for admission.',
    warnPaid: 'Some competitions are paid or held abroad — check the fees and travel costs in advance.',
    warnTeam: 'Team competitions need an adult mentor and equipment — start looking 2–3 months before registration.',
    warnDates: 'Dates in the catalogue are a guide from past seasons. Check them on the official site before registering.',
  },
  kk: {
    none: 'Бұл сынып пен тақырып бойынша каталогта әзірге жарыс жоқ. Тақырыпты алып тастаңыз немесе басқа сыныпты таңдаңыз.',
    headlineStart: (name) => `«${name}» жарысынан бастаңыз.`,
    headlineGoal: (name) => `Сыныбыңызға бұл тақырып бойынша бастапқы жарыстар аз — «${name}» жарысын мақсат етіп, ерте дайындала бастаңыз.`,
    looked: (grade, themes, level) => `Іріктеу ${grade} жасалды${themes ? `, тақырыптар: ${themes}` : ', сауалнамаңыз бойынша'}; тәжірибе — ${level}.`,
    grade: (n) => `${n}-сыныпқа`,
    college: 'колледж студентіне',
    level: { none: 'әзірге қатыспаған', school: 'мектеп кезеңі', city: 'қала немесе облыс', republican: 'республика', international: 'халықаралық деңгей' },
    starts: (names) => `Осы оқу жылында бастауға болады: ${names}.`,
    nexts: (names) => `Алғашқы тәжірибеден кейінгі қадам — ${names}.`,
    goals: (names) => `Бір-екі жылға мақсат — ${names}: оған іріктеу арқылы өтеді.`,
    stepSite: (name, reg) => `«${name}» сайтын ашып, биылғы маусымның шарттарын тексеріңіз. Тіркелу: ${reg}.`,
    stepTeam: 'Команда жинап, ересек жетекші табыңыз — мектептен немесе қалаңыздағы үйірмеден сұраңыз.',
    stepSolo: 'Ресми сайттан өткен жылдардың тапсырмаларын тауып, аптасына 2–3 сағат дайындалыңыз.',
    stepTask: 'Тіркелуді «Тапсырмаларға» қосыңыз — мерзімі күнтізбеңізде көрінеді.',
    target: { start: 'Алғашқы қатысу және тәжірибе', next: 'Келесі кезеңге өту', goal: '1–2 жылға мақсат' },
    fromKz: 'Қазақстаннан',
    registration: 'тіркелу',
    warnExam: 'Бітіруші сыныпта ең бастысы — емтихандар: түсуге ең көп пайда беретін бір-екі жарысты қалдырыңыз.',
    warnPaid: 'Кейбір жарыстар ақылы немесе басқа елде өтеді — жарна мен жол шығынын алдын ала нақтылаңыз.',
    warnTeam: 'Командалық жарыстарға ересек жетекші мен жабдық керек — тіркелуден 2–3 ай бұрын іздей бастаңыз.',
    warnDates: 'Каталогтағы күндер — өткен маусымдар бойынша бағдар. Тіркелер алдында ресми сайттан тексеріңіз.',
  },
};

/** Up to `limit` picks in the order a pupil takes them: what to start with, the next level, the goal. */
export function arrangePicks(recs, levelId, limit = 8) {
  const byStage = { start: [], next: [], goal: [] };
  for (const r of recs) byStage[stageOf(r.olympiad, levelId)].push(r);
  const quota = { start: Math.max(2, limit - 4), next: 2, goal: 2 };
  const out = [];
  for (const stage of ['start', 'next', 'goal']) out.push(...byStage[stage].slice(0, quota[stage]).map((r) => ({ ...r, stage })));
  // Free places go to whatever fits best among the rest.
  const taken = new Set(out.map((r) => r.olympiad.id));
  for (const r of recs) {
    if (out.length >= limit) break;
    if (!taken.has(r.olympiad.id)) out.push({ ...r, stage: stageOf(r.olympiad, levelId) });
  }
  // Inside a stage the recommender's order stays (the sort is stable): what was asked about first, then by score.
  const order = { start: 0, next: 1, goal: 2 };
  return out.slice(0, limit).sort((a, b) => order[a.stage] - order[b.stage]);
}

/**
 * The «Куда пойти» advice built from the recommender alone — shown when the language model is switched off or
 * did not answer, so the helper always says where to start. Same shape as the model's answer.
 */
export function offlineOlympiadAdvice(recs, { profile = null, ask = null, language = 'ru', limit = 8, now = new Date() } = {}) {
  const L = ADVICE_TEXT[language] || ADVICE_TEXT.ru;
  const levelId = ask?.level || profile?.olympiadLevel || 'none';
  const pool = ask?.focus?.length && recs.some((r) => r.onTopic) ? recs.filter((r) => r.onTopic) : recs;
  const picks = arrangePicks(pool, levelId, limit);
  if (!picks.length) return { headline: L.none, summary: '', picks: [], firstSteps: [], yearPlan: '', warnings: [] };

  const name = (r) => r.olympiad.shortName;
  const names = (list) => list.map((r) => `«${name(r)}»`).join(', ');
  const starts = picks.filter((r) => r.stage === 'start');
  const nexts = picks.filter((r) => r.stage === 'next');
  const goals = picks.filter((r) => r.stage === 'goal');
  const first = picks[0];
  const gradeNum = ask?.grade || GRADE_TO_NUMBER[profile?.grade] || 11;
  const inCollege = ask?.college ?? (!ask?.grade && profile?.grade === 'college');
  const themes = (ask?.focus || []).map(labelSubject).join(', ');
  // The first sentence of the catalogue description, as the end of «Начните с … — …» (the catalogue is in Russian).
  const about = (o) => {
    const sentence = String(o.description || '').split(/(?<=[.!?])\s+/)[0].replace(/[.!?]+$/, '');
    return language === 'ru' && sentence && !/^[A-ZА-ЯЁ]{2}/.test(sentence) ? sentence.charAt(0).toLowerCase() + sentence.slice(1) : language === 'ru' ? sentence : '';
  };

  const summary = [
    L.looked(inCollege ? L.college : L.grade(gradeNum), themes, L.level[levelId] || L.level.none),
    starts.length ? L.starts(names(starts.slice(0, 3))) : '',
    nexts.length ? L.nexts(names(nexts.slice(0, 2))) : '',
    goals.length ? L.goals(names(goals.slice(0, 2))) : '',
  ]
    .filter(Boolean)
    .join(' ');

  const calendar = buildOlympiadCalendar(picks, { now });
  const months = MONTHS[language] || MONTHS.ru;
  const yearPlan = calendar
    .map((m) => ({ label: months[Number(m.month.slice(5)) - 1], opens: m.items.filter((i) => i.phase === 'registration') }))
    .filter((m) => m.opens.length)
    .slice(0, 8)
    .map((m) => `- **${m.label}** — ${L.registration}: ${m.opens.map((i) => i.shortName).join('; ')}`)
    .join('\n');

  const warnings = [];
  if (!inCollege && gradeNum >= 11) warnings.push(L.warnExam);
  if (picks.some((r) => r.olympiad.format === 'team')) warnings.push(L.warnTeam);
  if (picks.some((r) => r.olympiad.fromKazakhstan?.how === 'abroad' || !/^(бесплатно|за счёт)/.test(r.olympiad.cost))) warnings.push(L.warnPaid);
  warnings.push(L.warnDates);

  return {
    headline: first.stage === 'goal' ? L.headlineGoal(name(first)) : L.headlineStart(name(first), about(first.olympiad)),
    summary,
    picks: picks.map((r) => ({
      id: r.olympiad.id,
      stage: r.stage,
      why: `${r.reasons.slice(0, 3).join('. ')}.${r.olympiad.fromKazakhstan?.note ? ` ${L.fromKz}: ${r.olympiad.fromKazakhstan.note}` : ''}`,
      whenToRegister: r.olympiad.timeline.registration,
      prepPlan: r.olympiad.tips,
      targetResult: L.target[r.stage],
    })),
    firstSteps: [L.stepSite(name(first), first.olympiad.timeline.registration), first.olympiad.format === 'individual' ? L.stepSolo : L.stepTeam, L.stepTask],
    yearPlan,
    warnings,
  };
}

/** A model that names fewer competitions than this gets its list filled up from the platform's arrangement. */
const MIN_ADVICE_PICKS = 4;

/**
 * The model's JSON turned into the advice the page shows. Only competitions of the shortlist stay: the pupil
 * can enter them by class, and their facts were given to the model. When the model named fewer than four, the
 * list is filled up from the platform's own arrangement — those picks carry `fromRules` (their text is the
 * catalogue's, in Russian). `null` when the model chose nothing usable: the caller then answers by the rules.
 */
export function adviceFromModel(data, recs, { profile = null, ask = null, language = 'ru', limit = 8, now = new Date() } = {}) {
  const levelId = ask?.level || profile?.olympiadLevel || 'none';
  const byId = new Map(recs.map((r) => [r.olympiad.id, r.olympiad]));
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const order = { start: 0, next: 1, goal: 2 };
  const seen = new Set();
  const picks = [];
  for (const x of Array.isArray(data?.picks) ? data.picks : []) {
    const o = x && byId.get(x.id);
    if (!o || seen.has(o.id) || picks.length >= limit) continue;
    seen.add(o.id);
    picks.push({ id: o.id, name: o.shortName, url: o.officialUrl, stage: order[x.stage] === undefined ? stageOf(o, levelId) : x.stage, why: text(x.why), whenToRegister: text(x.whenToRegister), prepPlan: text(x.prepPlan), targetResult: text(x.targetResult) });
  }
  if (!picks.length) return null;
  const wanted = Math.min(MIN_ADVICE_PICKS, limit);
  if (picks.length < wanted) {
    for (const x of offlineOlympiadAdvice(recs, { profile, ask, language, limit, now }).picks) {
      if (picks.length >= wanted) break;
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      picks.push({ ...x, name: byId.get(x.id).shortName, url: byId.get(x.id).officialUrl, fromRules: true });
    }
  }
  return {
    headline: text(data.headline),
    summary: text(data.summary),
    picks: picks.sort((a, b) => order[a.stage] - order[b.stage]),
    firstSteps: (Array.isArray(data.firstSteps) ? data.firstSteps : []).map(text).filter(Boolean).slice(0, 5),
    yearPlan: text(data.yearPlan),
    warnings: (Array.isArray(data.warnings) ? data.warnings : []).map(text).filter(Boolean).slice(0, 6),
  };
}
