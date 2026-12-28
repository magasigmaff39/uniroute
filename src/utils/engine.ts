// The advice engine: the readiness index, the ranked list of institutions and the step-by-step plan.
//
// Everything it says depends on the applicant's own answers — where they are going (Kazakhstan or abroad), what
// kind of institution (a university, a college, a school), which direction and in which year. It never names an
// exam, a scholarship or a university the applicant did not choose, and never shows a date that has passed.
import { uniShort } from './uniName';
import type { ApplicantProfile, DiagnosticResult, FitTier, ProfileFact, RoadmapStep, RoadmapSubtask, TargetRegion, University } from '../types';
import { UNIVERSITY_DATABASE, UNIVERSITY_BY_ID } from '../data/universities';
import { estimateChance, needsLanguageCertificate, normalizeGpa } from '../../shared/logic/chance.js';
import { opensAdmission } from '../../shared/logic/dates.js';
import { directionFit, rawFit, scoreUniversityFit } from '../../shared/logic/match.js';
import { directionText, hasCreativeExam, keySubjects, untPairText } from './direction';

type Track = 'university' | 'college' | 'school' | 'all';

/** What the applicant's answers mean for the advice. */
interface Context {
  track: Track;
  regions: TargetRegion[];
  /** Kazakhstan is among the destinations (or no destination is chosen yet) */
  kz: boolean;
  /** At least one destination outside Kazakhstan */
  abroad: boolean;
  /** The applicant's own list */
  targets: University[];
  /** An English certificate is part of admission somewhere on the way */
  needsCertificate: boolean;
  usesSat: boolean;
  satRequired: boolean;
  usesUnt: boolean;
  /** The last school years or after school: time to apply, not only to prepare */
  finalYears: boolean;
  /** Grades 7–9: exams and applications are years away */
  early: boolean;
  /** A creative speciality: creative exams instead of the profile subjects of the ЕНТ */
  creative: boolean;
  /** «Фармацевт, Психолог» or the chosen spheres; empty when nothing is chosen */
  direction: string;
  /** Profile subjects of the ЕНТ when the chosen professions agree on one pair */
  pair: string;
  /** School subjects of the direction */
  subjects: string[];
}

const trackOf = (profile: ApplicantProfile): Track =>
  profile.targetTrack || (profile.grade === 'grade_7' || profile.grade === 'grade_8' ? 'school' : profile.grade === 'college' ? 'college' : 'university');

function contextOf(profile: ApplicantProfile): Context {
  const regions = profile.targetRegions || [];
  const track = trackOf(profile);
  const targets = (profile.targetUniversityIds || []).map((id) => UNIVERSITY_BY_ID.get(id)).filter((u): u is University => Boolean(u));
  const abroad = regions.some((r) => r !== 'kazakhstan') || targets.some((u) => u.region !== 'kazakhstan');
  const kz = regions.includes('kazakhstan') || regions.length === 0 || targets.some((u) => u.region === 'kazakhstan');
  const university = track === 'university' || track === 'all';
  return {
    track,
    regions,
    kz,
    abroad,
    targets,
    needsCertificate: abroad || targets.some((u) => needsLanguageCertificate(u)),
    usesSat: university && (regions.includes('usa_canada') || targets.some((u) => Boolean(u.minSat))),
    satRequired: targets.some((u) => Boolean(u.minSat) && u.admissions?.testPolicy === 'required'),
    usesUnt: university && (kz || targets.some((u) => Boolean(u.minUnt))),
    finalYears: profile.grade === 'grade_11' || profile.grade === 'grade_12' || profile.grade === 'gap_year' || profile.grade === 'college',
    early: profile.grade === 'grade_7' || profile.grade === 'grade_8' || profile.grade === 'grade_9',
    creative: hasCreativeExam(profile),
    direction: directionText(profile, 'ru'),
    pair: untPairText(profile, 'ru'),
    subjects: keySubjects(profile, 3),
  };
}

/**
 * Before the first test a fresh account still holds the demo persona: its exams and awards are not the
 * applicant's, so nothing in the plan is ticked off on their strength.
 */
const knows = (profile: ApplicantProfile, fact: ProfileFact): boolean => Boolean(profile.assessmentLevel || profile.fieldSources?.[fact]);

const GRADE_PHRASE: Record<string, string> = {
  grade_7: 'в 7-м классе',
  grade_8: 'в 8-м классе',
  grade_9: 'в 9-м классе',
  grade_10: 'в 10-м классе',
  grade_11: 'в 11-м классе',
  grade_12: 'в 12-м классе',
  college: 'ещё во время учёбы в колледже',
  gap_year: 'сразу после школы',
};

const CEFR_SCORE: Record<string, number> = { A1: 25, A2: 38, B1: 52, B2: 68, C1: 84, C2: 94 };

// ---------------------------------------------------------------------------
// 1. Readiness: what is already strong and what stands in the way

export function runDiagnostic(profile: ApplicantProfile): DiagnosticResult {
  const c = contextOf(profile);
  const normGpa = normalizeGpa(profile.gpa, profile.gpaScale);
  // Counts are taken among the institutions the applicant is actually choosing from (kind and countries).
  const inChoice = UNIVERSITY_DATABASE.filter((u) => (c.track === 'all' || (u.category || 'university') === c.track) && (!c.regions.length || c.regions.includes(u.region)));
  const pool = inChoice.length >= 5 ? inChoice : UNIVERSITY_DATABASE;
  const gpaPass = pool.filter((u) => normGpa >= u.minGpa).length;
  const ielts = profile.hasIelts && profile.ieltsScore ? profile.ieltsScore : null;
  const certified = pool.filter((u) => needsLanguageCertificate(u));
  const ieltsPass = ielts ? certified.filter((u) => ielts >= u.minIelts).length : 0;
  const unt = profile.hasUnt && profile.untScore ? profile.untScore : null;
  const untPool = pool.filter((u) => Boolean(u.minUnt));
  const untPass = unt ? untPool.filter((u) => unt >= (u.minUnt as number)).length : 0;

  // Academic readiness (0–100): the grades plus the exam of the chosen way
  let academic = Math.round((normGpa / 4.0) * 80);
  if (profile.hasSat && profile.satScore && (c.usesSat || !unt)) {
    if (profile.satScore >= 1500) academic += 20;
    else if (profile.satScore >= 1400) academic += 15;
    else if (profile.satScore >= 1250) academic += 10;
    else academic += 5;
  } else if (unt) {
    if (unt >= 120) academic += 20;
    else if (unt >= 100) academic += 15;
    else academic += 8;
  } else {
    academic += 5;
  }
  academic = Math.min(100, Math.max(30, academic));

  // Language (0–100): the certificate when there is one, otherwise the applicant's own estimate of the level
  let language: number;
  if (ielts) {
    if (ielts >= 7.5) language = 98;
    else if (ielts >= 7.0) language = 90;
    else if (ielts >= 6.5) language = 80;
    else if (ielts >= 6.0) language = 68;
    else language = 55;
  } else {
    const self = (profile.englishLevel && CEFR_SCORE[profile.englishLevel]) || 45;
    language = c.needsCertificate ? Math.max(30, self - 10) : self;
  }

  // Achievements outside lessons (0–100)
  let portfolio = 40;
  if (profile.olympiadLevel === 'international') portfolio += 55;
  else if (profile.olympiadLevel === 'republican') portfolio += 45;
  else if (profile.olympiadLevel === 'city') portfolio += 30;
  else if (profile.olympiadLevel === 'school') portfolio += 15;
  portfolio += Math.min(25, (profile.leadershipActivities || []).length * 10);
  portfolio = Math.min(100, portfolio);

  // Money (0–100)
  let financialFeasibility: number;
  if (profile.budgetTier === 'grant_only') financialFeasibility = academic >= 80 || portfolio >= 75 ? 90 : 70;
  else if (profile.budgetTier === 'up_to_5k') financialFeasibility = 85;
  else financialFeasibility = 95;

  // English decides little where nobody asks for a certificate (the ЕНТ, a college, a local school).
  const overall = c.needsCertificate
    ? Math.round(academic * 0.35 + language * 0.25 + portfolio * 0.25 + financialFeasibility * 0.15)
    : Math.round(academic * 0.5 + language * 0.1 + portfolio * 0.25 + financialFeasibility * 0.15);

  // --- Strengths
  const strengths: DiagnosticResult['strengths'] = [];
  if (normGpa >= 3.7) {
    strengths.push({
      title: `Сильные оценки: средний балл ${profile.gpa} из ${profile.gpaScale === '5.0' ? 5 : 4}`,
      desc: `По оценкам вы проходите порог в ${gpaPass} из ${pool.length} заведений нашей базы, которые подходят под ваш выбор.`,
      icon: 'GraduationCap',
    });
  }
  if (unt && unt >= 100 && c.usesUnt) {
    strengths.push({
      title: `Высокий балл ЕНТ: ${unt} из 140`,
      desc: untPool.length ? `Этого хватает для порога в ${untPass} из ${untPool.length} вузов Казахстана в нашей базе. Проходной балл на грант зависит от специальности — сверьте его с прошлогодним.` : 'С таким баллом можно участвовать в конкурсе на грант. Проходной балл зависит от специальности — сверьте его с прошлогодним.',
      icon: 'Award',
    });
  }
  if (ielts && ielts >= 6.5) {
    strengths.push({
      title: `${ielts >= 7.0 ? 'Отличный английский' : 'Уверенный английский'}: IELTS ${ielts}`,
      desc: certified.length ? `Балл проходит языковой порог в ${ieltsPass} из ${certified.length} заведений базы, где нужен сертификат.` : 'Сертификат пригодится для программ на английском языке и стипендий.',
      icon: 'Languages',
    });
  }
  if (profile.olympiadLevel === 'republican' || profile.olympiadLevel === 'international') {
    strengths.push({
      title: profile.olympiadLevel === 'international' ? 'Международная олимпиада или конкурс' : 'Республиканская олимпиада или конкурс',
      desc: 'Такие результаты дают преимущество в конкурсе на грант и при отборе в сильные заведения. Какие дипломы учитываются, написано в правилах приёма каждого вуза.',
      icon: 'Trophy',
    });
  }
  if ((profile.leadershipActivities || []).length >= 2) {
    strengths.push({
      title: 'Есть дела вне уроков',
      desc: 'Проекты, кружки и волонтёрство показывают инициативность — их учитывают зарубежные вузы и многие стипендиальные программы.',
      icon: 'Users',
    });
  }
  if (profile.hasSat && profile.satScore && profile.satScore >= 1450 && c.usesSat) {
    strengths.push({
      title: `Высокий балл SAT: ${profile.satScore}`,
      desc: 'С таким результатом можно подаваться в большинство вузов, которые принимают SAT, и претендовать на стипендии.',
      icon: 'Award',
    });
  }
  if (!strengths.length) {
    strengths.push({
      title: 'Вы начали заранее',
      desc: `Вы планируете поступление ${GRADE_PHRASE[profile.grade] || 'заранее'} — есть время подготовиться без спешки.`,
      icon: 'Compass',
    });
  }

  // --- What stands in the way
  const bottlenecks: DiagnosticResult['bottlenecks'] = [];

  if (c.usesUnt && !unt && c.finalYears && profile.grade !== 'college') {
    bottlenecks.push({
      title: 'Ещё нет результата ЕНТ',
      desc: `В вузы Казахстана и на государственный грант поступают по ЕНТ.${c.pair ? ` Профильные предметы для вашего выбора: ${c.pair}.` : c.creative ? ' На творческие специальности вместо профильных предметов сдают творческие экзамены в вузе.' : ' Профильные предметы зависят от специальности.'}`,
      severity: 'high',
      action: 'Узнать даты ЕНТ на testcenter.kz и начать решать пробные тесты.',
    });
  }

  if (c.needsCertificate && !ielts && !c.early) {
    const named = c.targets.filter((u) => needsLanguageCertificate(u) && u.minIelts > 0).slice(0, 2);
    bottlenecks.push({
      title: 'Нет сертификата по английскому',
      desc: named.length
        ? `Его просят заведения из вашего списка: ${named.map((u) => `${uniShort(u)} — IELTS от ${u.minIelts}`).join(', ')}.`
        : 'Зарубежные вузы и программы на английском языке просят IELTS, TOEFL или свой языковой тест.',
      severity: c.abroad && c.finalYears ? 'high' : 'medium',
      action: 'Пройти пробный тест, чтобы узнать свой уровень, и выбрать дату экзамена.',
    });
  } else if (c.needsCertificate && ielts && !c.early) {
    const short = c.targets.filter((u) => needsLanguageCertificate(u) && u.minIelts > ielts);
    if (short.length) {
      bottlenecks.push({
        title: `IELTS ${ielts} пока ниже порога`,
        desc: `Не хватает для: ${short.slice(0, 3).map((u) => `${uniShort(u)} (нужно ${u.minIelts})`).join(', ')}.`,
        severity: 'medium',
        action: 'Подтянуть самые слабые разделы теста и пересдать.',
      });
    } else if (!c.targets.length && c.abroad && ielts < 6.5) {
      bottlenecks.push({
        title: `IELTS ${ielts}: для части зарубежных вузов мало`,
        desc: 'Многие зарубежные программы просят 6.5 и выше. Точный порог указан на странице приёма каждого вуза.',
        severity: 'medium',
        action: 'Добавить вузы в свой список — система сравнит ваш балл с их порогами.',
      });
    }
  }

  if (c.usesSat && !profile.hasSat && !c.early) {
    bottlenecks.push({
      title: 'Нет результата SAT',
      desc: c.satRequired
        ? 'В вашем списке есть вуз, где SAT обязателен.'
        : 'Часть вузов США и некоторые вузы Азии просят SAT или учитывают его при распределении стипендий. Нужен ли он вам, написано на странице приёма каждого вуза.',
      severity: c.satRequired ? 'high' : 'medium',
      action: c.satRequired ? 'Записаться на ближайшую дату SAT и составить план подготовки.' : 'Проверить требование SAT у вузов из своего списка.',
    });
  }

  if (profile.budgetTier === 'grant_only') {
    bottlenecks.push({
      title: 'Нужен полный грант',
      desc:
        c.track === 'school'
          ? 'Платное обучение вы не рассматриваете — выбирайте школы с бесплатным обучением или грантами: туда берут по конкурсному экзамену.'
          : c.track === 'college'
          ? 'Платное обучение вы не рассматриваете — значит, всё решает конкурс среднего балла аттестата на бесплатные места.'
          : c.abroad
            ? 'Платное обучение вы не рассматриваете. За рубежом полные стипендии есть не везде и конкурс на них высокий — нужен запасной вариант.'
            : 'Платное обучение вы не рассматриваете — значит, всё решает конкурс на государственный грант: балл ЕНТ и выбор специальности.',
      severity: 'medium',
      action: 'Добавить в список 2–3 варианта, где ваш шанс на бесплатное место выше среднего.',
    });
  }

  if (c.abroad && c.track !== 'school' && (profile.leadershipActivities || []).length === 0) {
    bottlenecks.push({
      title: 'Мало достижений вне уроков',
      desc: 'Зарубежные вузы смотрят не только на оценки: им важны проекты, конкурсы, волонтёрство — то, что вы делали сами.',
      severity: c.early ? 'info' : 'medium',
      action: `Выбрать одно дело${c.direction ? ` по направлению «${c.direction}»` : ' по своему направлению'} и довести его до результата за 2–3 месяца.`,
    });
  }

  if (!profile.targetMajors?.length && c.track !== 'school') {
    bottlenecks.push({
      title: 'Направление ещё не выбрано',
      desc: 'От него зависят экзамены, список заведений и советы.',
      severity: 'info',
      action: 'Отметить в профиле сферы, которые вам интересны.',
    });
  }

  // --- The advice: built from the applicant's own list, not from a list of famous names
  const tiers = c.targets.filter((u) => u.dataLevel !== 'world').map((u) => estimateChance(profile, u).tier);
  const hard = tiers.filter((t) => t === 'Dream').length;
  const real = tiers.filter((t) => t === 'Target').length;
  const safe = tiers.filter((t) => t === 'Safety').length;
  const focus = bottlenecks.find((b) => b.severity === 'high') || bottlenecks.find((b) => b.severity === 'medium');
  const listAdvice = !tiers.length
    ? 'Начните со списка: один-два варианта, куда поступить сложно, два-три реальных и один-два надёжных. В «Подборе» видно, какие заведения подходят под ваши оценки и направление.'
    : `В вашем списке сейчас: сложных — ${hard}, реальных — ${real}, надёжных — ${safe}. ${
        safe === 0 ? 'Добавьте хотя бы один надёжный вариант (шанс от 60%) — это ваш запасной план.' : hard === 0 && real + safe >= 2 ? 'Запасные варианты есть — можно добавить и вариант посложнее.' : 'Список сбалансирован.'
      }`;
  const focusAdvice = focus ? ` Главное сейчас: ${focus.action.charAt(0).toLowerCase()}${focus.action.slice(1)}` : ' Серьёзных препятствий не видно — держите темп и следите за сроками.';
  const opening = profile.advisorTone === 'strategic' ? '' : profile.advisorTone === 'academic' ? 'Оценки — ваша основа, остальное достраивается шаг за шагом. ' : 'Не нужно делать всё сразу — идите по шагам. ';
  const strategicAdvice = `${opening}${listAdvice}${focusAdvice}`;

  const recommendedCategoryFocus =
    c.track === 'school'
      ? 'Вступительные экзамены в школу'
      : c.track === 'college'
        ? 'Колледж: конкурс аттестатов и бесплатные места'
        : !c.abroad
          ? profile.budgetTier === 'grant_only'
            ? 'Государственный грант в вузах Казахстана'
            : 'Вузы Казахстана: грант и платное обучение'
          : profile.budgetTier === 'grant_only'
            ? c.kz
              ? 'Гранты Казахстана и полные стипендии за рубежом'
              : 'Зарубежные программы с полной стипендией'
            : c.kz
              ? 'Зарубежные вузы и запасной вариант в Казахстане'
              : 'Зарубежные вузы по вашему бюджету';

  return { readiness: { overall, academic, language, portfolio, financialFeasibility }, strengths, bottlenecks, strategicAdvice, recommendedCategoryFocus };
}

// ---------------------------------------------------------------------------
// 2. The ranked list of institutions

export function matchUniversities(profile: ApplicantProfile): University[] {
  const normGpa = normalizeGpa(profile.gpa, profile.gpaScale);
  const track = trackOf(profile);
  const regions = profile.targetRegions || [];
  const direction = directionText(profile, 'ru');
  const scale = profile.gpaScale === '5.0' ? 5 : 4;
  // Ordering keys kept outside the returned objects: the list is ranked by the uncapped fit.
  const order = new Map<string, { inTrack: number; inRegion: number; inDirection: number; raw: number; probability: number }>();

  const scored = UNIVERSITY_DATABASE.map((uni) => {
    const raw = rawFit(profile, uni);
    // The tier comes from the shared, explainable chance model (the same numbers the backend and the details panel use)
    const chance = estimateChance(profile, uni);
    const fitTier: FitTier = chance.tier;
    const level = directionFit(profile, uni);
    order.set(uni.id, {
      inTrack: track === 'all' || (uni.category || 'university') === track ? 1 : 0,
      inRegion: regions.includes(uni.region) ? 1 : 0,
      inDirection: level,
      raw,
      probability: chance.probability,
    });

    // «Почему подходит»: only statements the applicant's own numbers support.
    const notes: string[] = [];
    if (uni.category !== 'school' && (profile.targetMajors || []).length) {
      notes.push(
        level === 2
          ? direction
            ? `Здесь учат по вашему направлению («${direction}»).`
            : 'Здесь учат по вашему направлению.'
          : level === 1
            ? 'Есть близкие программы, но вашей среди основных нет — проверьте список специальностей на официальном сайте.'
            : 'Вашего направления среди основных программ нет — проверьте список специальностей на официальном сайте.',
      );
    }
    const minOnScale = scale === 5 ? ((uni.minGpa / 4) * 5).toFixed(1) : uni.minGpa.toFixed(1);
    notes.push(normGpa >= uni.minGpa ? `Ваш средний балл ${profile.gpa} из ${scale} проходит порог.` : `Ваш средний балл ${profile.gpa} из ${scale} пока ниже порога (нужно от ${minOnScale}).`);
    if (needsLanguageCertificate(uni) && uni.minIelts > 0) {
      notes.push(!profile.hasIelts ? `Нужен IELTS от ${uni.minIelts} — сертификата пока нет.` : (profile.ieltsScore || 0) >= uni.minIelts ? `IELTS ${profile.ieltsScore} проходит порог ${uni.minIelts}.` : `IELTS ${profile.ieltsScore} пока ниже порога ${uni.minIelts}.`);
    }
    if (uni.minUnt) {
      notes.push(!profile.hasUnt ? `Для гранта нужен ЕНТ (ориентир — от ${uni.minUnt} баллов).` : (profile.untScore || 0) >= uni.minUnt ? `ЕНТ ${profile.untScore} проходит порог ${uni.minUnt}.` : `ЕНТ ${profile.untScore} пока ниже порога ${uni.minUnt}.`);
    }
    if (profile.budgetTier === 'grant_only' || profile.budgetTier === 'up_to_5k') {
      notes.push(
        uni.hasFullGrantOrScholarship
          ? `Есть путь к бесплатному обучению: ${uni.scholarshipName}.`
          : `Полного гранта нет, обучение — около $${uni.tuitionUSDPerYear.toLocaleString('en-US')} в год.`,
      );
    }

    return { ...uni, matchScore: scoreUniversityFit(profile, uni), fitTier, whyItFits: `${uni.whyItFits} ${notes.join(' ')}`.trim() };
  });

  // The same priorities as the automatic pick (shared/logic/match.js): the chosen kind first, then the chosen
  // countries, then the institutions that teach the chosen direction, then the fit and the estimated chance.
  scored.sort((a, b) => {
    const ka = order.get(a.id)!;
    const kb = order.get(b.id)!;
    return kb.inTrack - ka.inTrack || kb.inRegion - ka.inRegion || kb.inDirection - ka.inDirection || kb.raw - ka.raw || kb.probability - ka.probability;
  });

  return scored;
}

// ---------------------------------------------------------------------------
// 3. The plan: steps with dates counted from the year of admission

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const ASAP = 'как можно скорее';

/** The year the applicant enters: the one in the profile, otherwise the nearest autumn. */
function admissionYear(profile: ApplicantProfile, now: Date): number {
  const year = Number(profile.targetYear);
  if (year >= 2000 && year < 2100) return year;
  return now.getFullYear() + (now.getMonth() >= 8 ? 1 : 0);
}

/** Periods counted in months from September of the admission year (−8 is January); a period never lies in the past. */
function calendarOf(year: number, now: Date) {
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const at = (offset: number) => new Date(year, 8 + offset, 1);
  const span = (from: number, to: number): string => {
    const end = at(to);
    if (end < thisMonth) return ASAP;
    const start = at(from) < thisMonth ? thisMonth : at(from);
    if (start.getFullYear() !== end.getFullYear()) return `${MONTHS[start.getMonth()]} ${start.getFullYear()} – ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
    if (start.getMonth() === end.getMonth()) return `${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
    return `${MONTHS[start.getMonth()]} – ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
  };
  /** Months until the studies begin */
  const monthsLeft = (year - now.getFullYear()) * 12 + (8 - now.getMonth());
  return { span, monthsLeft };
}
type Calendar = ReturnType<typeof calendarOf>;

/** One task per institution of the applicant's own list, with its real dates and official page. */
function targetSubtasks(targets: University[]): RoadmapSubtask[] {
  return targets.slice(0, 6).map((u) => {
    const dates = [u.earlyDeadline && `${opensAdmission(u.earlyDeadline) ? 'приём документов — с' : 'ранний срок —'} ${u.earlyDeadline}`, u.regularDeadline && `${opensAdmission(u.earlyDeadline) ? 'последний день' : 'основной срок'} — ${u.regularDeadline}`].filter(Boolean).join(', ');
    return {
      id: `dl-uni-${u.id}`,
      title: `Подать документы в ${uniShort(u)}: ${dates || 'срок уточните на официальном сайте'}${u.officialPortalUrl ? ` (${u.officialPortalUrl})` : ''}`,
      isCompleted: false,
      ...(u.regularDeadline ? { deadline: u.regularDeadline } : {}),
    };
  });
}

/** The exams an institution asks for, with its own numbers — only those that are part of its admission. */
function requirementLine(u: University): string {
  const parts: string[] = [];
  if (needsLanguageCertificate(u) && u.minIelts > 0) parts.push(`IELTS от ${u.minIelts}`);
  if (u.minSat) parts.push(`SAT от ${u.minSat}`);
  if (u.minUnt) parts.push(`ЕНТ от ${u.minUnt}`);
  return parts.length ? `Ориентиры ${uniShort(u)}: ${parts.join(', ')}.` : `Какие экзамены нужны в ${uniShort(u)}, указано на официальном сайте.`;
}

export function generateRoadmap(profile: ApplicantProfile, _matchedUnis: University[], now: Date = new Date()): RoadmapStep[] {
  const c = contextOf(profile);
  const year = admissionYear(profile, now);
  const cal = calendarOf(year, now);
  const primary = c.targets[0] || null;
  const category = primary?.category || (c.track !== 'all' ? c.track : 'university');
  const steps = category === 'school' ? schoolPlan(profile, c, cal, primary) : category === 'college' ? collegePlan(profile, c, cal, primary) : universityPlan(profile, c, cal, primary);

  // The year in the profile has already begun: say so instead of silently planning for a past autumn.
  if (cal.monthsLeft <= 0) {
    steps.unshift({
      id: 'step-year',
      title: `Приём ${year} года уже прошёл`,
      category: 'deadlines',
      timeFrame: 'immediate',
      targetDate: ASAP,
      description: `В профиле указан ${year} год поступления. Если вы поступаете позже, поменяйте год — сроки в плане пересчитаются.`,
      isKeyMilestone: true,
      guidanceTip: 'Некоторые заведения ведут дополнительный набор — спросите об этом в приёмной комиссии.',
      subtasks: [{ id: 'year-1', title: 'Указать в профиле год, в котором вы будете поступать', isCompleted: false }],
    });
  }
  return steps;
}

// --- A school or a lyceum

function schoolPlan(profile: ApplicantProfile, c: Context, cal: Calendar, primary: University | null): RoadmapStep[] {
  const name = primary ? uniShort(primary) : '';
  const policy = primary?.admissions?.testPolicy || '';
  const described = /[а-яё]/i.test(policy) ? policy : '';
  return [
    {
      id: 'step-school-exams',
      title: name ? `Вступительные экзамены в ${name}` : 'Вступительные экзамены в школу',
      category: 'exams',
      timeFrame: 'immediate',
      targetDate: cal.span(-8, -5),
      description: described ? `Как проходит отбор: ${described.charAt(0).toLowerCase()}${described.slice(1)}.` : 'Школы и лицеи проводят собственные экзамены — обычно математика, язык обучения и английский.',
      isKeyMilestone: true,
      guidanceTip: 'Задания прошлых лет и образцы тестов школы обычно публикуют на своих сайтах — начните с них.',
      templateAvailable: true,
      subtasks: [
        { id: 'sch-ex-1', title: `Узнать формат и предметы экзамена на сайте ${name || 'школы'}`, isCompleted: false },
        { id: 'sch-ex-2', title: 'Решить задания прошлых лет или образцы тестов', isCompleted: false },
        { id: 'sch-ex-3', title: 'Написать один пробный тест на время — как на настоящем экзамене', isCompleted: false },
      ],
    },
    {
      id: 'step-school-docs',
      title: 'Документы для школы',
      category: 'documents',
      timeFrame: '1-2_months',
      targetDate: cal.span(-7, -5),
      description: 'Список документов у каждой школы свой — сверьте его на официальном сайте.',
      isKeyMilestone: false,
      guidanceTip: 'Медицинские справки делайте заранее: перед окончанием приёма в поликлиниках очереди.',
      templateAvailable: true,
      subtasks: [
        { id: 'sch-doc-1', title: 'Получить табель с оценками за прошлый учебный год', isCompleted: false },
        { id: 'sch-doc-2', title: 'Оформить медицинские документы, которые просит школа (обычно справка 075/у и карта прививок)', isCompleted: false },
        { id: 'sch-doc-3', title: 'Подготовить свидетельство о рождении или удостоверение личности и фото', isCompleted: false },
        { id: 'sch-doc-4', title: 'Собрать дипломы олимпиад и конкурсов, если они есть', isCompleted: knows(profile, 'olympiadLevel') && profile.olympiadLevel !== 'none' },
      ],
    },
    {
      id: 'step-school-application',
      title: name ? `Подача заявления в ${name}` : 'Подача заявления',
      category: 'deadlines',
      timeFrame: '3-6_months',
      targetDate: primary?.regularDeadline || cal.span(-6, -4),
      description: 'Заявление подают на сайте школы или в приёмной. Сроки вашего списка — в задачах ниже.',
      isKeyMilestone: true,
      guidanceTip: 'После подачи сохраните подтверждение и пропуск на экзамен.',
      subtasks: [
        ...targetSubtasks(c.targets),
        ...(c.targets.length ? [] : [{ id: 'dl-0', title: 'Добавить в свой список школы, которые вам интересны', isCompleted: false }]),
        { id: 'sch-app-2', title: 'Узнать про гранты, скидки и стипендии школы и подать на них заявку', isCompleted: false },
        { id: 'sch-app-3', title: 'Сохранить подтверждение подачи и пропуск на экзамен', isCompleted: false },
      ],
    },
    {
      id: 'step-school-final',
      title: 'Экзамен и зачисление',
      category: 'deadlines',
      timeFrame: 'final',
      targetDate: cal.span(-5, -3),
      description: 'После экзамена школа публикует результаты и приглашает оформить документы.',
      isKeyMilestone: true,
      guidanceTip: 'В день экзамена возьмите документ, удостоверяющий личность, пропуск и запасную ручку.',
      subtasks: [
        { id: 'sch-fin-1', title: 'Прийти на экзамен с документом и пропуском', isCompleted: false },
        { id: 'sch-fin-2', title: 'Посмотреть результаты на сайте школы', isCompleted: false },
        { id: 'sch-fin-3', title: 'Принести оригиналы документов и подписать договор', isCompleted: false },
      ],
    },
  ];
}

// --- A college

function collegePlan(profile: ApplicantProfile, c: Context, cal: Calendar, primary: University | null): RoadmapStep[] {
  const name = primary ? uniShort(primary) : 'колледж';
  const foreign = Boolean(primary && primary.region !== 'kazakhstan');
  const canada = primary?.region === 'usa_canada';
  const hasIelts = knows(profile, 'english') && profile.hasIelts;
  return [
    {
      id: 'step-college-academic',
      title: 'Средний балл аттестата',
      category: 'exams',
      timeFrame: 'immediate',
      targetDate: cal.span(-6, -3),
      description: foreign ? 'Зарубежные колледжи смотрят на оценки и на уровень английского.' : 'В колледжи Казахстана принимают по конкурсу среднего балла аттестата — ЕНТ не нужен.',
      isKeyMilestone: true,
      guidanceTip: 'На творческие специальности сдают творческий экзамен; на медицинские и педагогические обычно есть дополнительное испытание. Условия публикует сам колледж.',
      templateAvailable: true,
      subtasks: [
        { id: 'col-ac-1', title: 'Подтянуть оценки до конца учебного года: в конкурсе участвует средний балл аттестата', isCompleted: false },
        { id: 'col-ac-2', title: c.subjects.length ? `Уделить внимание предметам вашего направления: ${c.subjects.join(', ')}` : 'Выбрать специальность — от неё зависит, какие предметы важнее', isCompleted: false },
        { id: 'col-ac-4', title: `Узнать на сайте колледжа, есть ли по вашей специальности экзамен, творческий конкурс или тестирование`, isCompleted: false },
        ...(foreign ? [{ id: 'col-ac-3', title: `Сдать тест по английскому, который принимает колледж${primary && primary.minIelts > 0 ? ` (ориентир — IELTS от ${primary.minIelts})` : ''}`, isCompleted: hasIelts }] : []),
      ],
    },
    {
      id: 'step-college-docs',
      title: 'Документы для колледжа',
      category: 'documents',
      timeFrame: '1-2_months',
      targetDate: cal.span(-3, -2),
      description: 'Документы подают через eGov или в приёмной комиссии колледжа.',
      isKeyMilestone: false,
      guidanceTip: 'Аттестат выдают в июне — заранее узнайте, принимает ли ваш колледж документы онлайн.',
      templateAvailable: true,
      subtasks: [
        { id: 'col-doc-1', title: 'Получить аттестат (свидетельство) за 9 или 11 класс с приложением', isCompleted: false },
        { id: 'col-doc-2', title: 'Пройти медосмотр и получить справку 075/у', isCompleted: false },
        { id: 'col-doc-3', title: 'Подготовить удостоверение личности или свидетельство о рождении и 4 фото 3×4', isCompleted: false },
        { id: 'col-doc-4', title: 'Если нужно общежитие — подать заявление на место вместе с документами', isCompleted: false },
      ],
    },
    {
      id: 'step-college-grants',
      title: foreign ? `Подача документов в ${name}` : 'Подача документов и конкурс на бесплатное место',
      category: 'deadlines',
      timeFrame: '3-6_months',
      targetDate: primary?.regularDeadline || cal.span(-3, -1),
      description: foreign
        ? 'У зарубежного колледжа свой сайт подачи и свои сроки — они указаны в задачах ниже.'
        : 'Бесплатные места (государственный образовательный заказ) распределяют по конкурсу аттестатов.',
      isKeyMilestone: true,
      guidanceTip: foreign ? 'Не откладывайте подачу на последний день: сайты приёмных комиссий перед сроком часто перегружены.' : 'В заявлении можно указать несколько специальностей по приоритету — правила текущего года уточните в приёмной комиссии.',
      subtasks: [
        ...targetSubtasks(c.targets),
        ...(c.targets.length ? [] : [{ id: 'dl-0', title: 'Добавить в свой список колледжи, которые вам интересны', isCompleted: false }]),
        ...(foreign ? [] : [{ id: 'col-gr-1', title: `Подать заявление в ${name} — через eGov или в приёмной комиссии`, isCompleted: false }]),
        { id: 'col-gr-2', title: 'Пройти экзамен, творческий конкурс или собеседование, если они есть по вашей специальности', isCompleted: false },
        { id: 'col-gr-3', title: foreign ? 'Дождаться решения и подтвердить место' : 'Проверить списки получивших бесплатное место на сайте колледжа', isCompleted: false },
      ],
    },
    {
      id: 'step-college-pathway',
      title: 'Зачисление и начало учёбы',
      category: 'deadlines',
      timeFrame: 'final',
      targetDate: cal.span(-1, 0),
      description: 'После зачисления остаётся оформить документы и узнать, как устроена учёба.',
      isKeyMilestone: true,
      guidanceTip: 'Если потом планируете идти в вуз, спросите, с какими университетами у колледжа есть сокращённые программы.',
      subtasks: [
        { id: 'col-pw-1', title: 'Принести оригиналы документов и подписать договор', isCompleted: false },
        { id: 'col-pw-2', title: 'Узнать расписание, условия стипендии и общежития', isCompleted: false },
        ...(canada ? [{ id: 'col-pw-3', title: 'Оформить разрешение на учёбу в Канаде (Study Permit)', isCompleted: false }] : []),
      ],
    },
  ];
}

// --- A university

function universityPlan(profile: ApplicantProfile, c: Context, cal: Calendar, primary: University | null): RoadmapStep[] {
  const hasIelts = knows(profile, 'english') && profile.hasIelts;
  const hasSat = knows(profile, 'exams') && profile.hasSat;
  const hasUnt = knows(profile, 'exams') && profile.hasUnt;
  const awards = knows(profile, 'olympiadLevel') && profile.olympiadLevel !== 'none';
  const own = targetSubtasks(c.targets);

  // More than a school year and a half ahead: grades, subjects and achievements come before any application.
  if (cal.monthsLeft > 20) {
    return [
      {
        id: 'step-foundation',
        title: 'Оценки и предметы вашего направления',
        category: 'exams',
        timeFrame: 'immediate',
        targetDate: 'этот учебный год',
        description: 'До подачи документов больше года. Сейчас важнее всего оценки и знания по предметам, которые понадобятся для поступления.',
        isKeyMilestone: true,
        guidanceTip: c.kz ? 'Профильные предметы ЕНТ зависят от специальности — чем раньше вы их знаете, тем проще готовиться.' : 'Зарубежные вузы смотрят оценки за несколько лет, а не только за выпускной класс.',
        subtasks: [
          {
            id: 'fnd-1',
            title: c.subjects.length ? `Держать высокие оценки по предметам: ${c.subjects.join(', ')}` : 'Выбрать в профиле сферы, которые вам интересны, — от них зависят нужные предметы',
            isCompleted: false,
          },
          ...(c.usesUnt
            ? [
                {
                  id: 'fnd-2',
                  title: c.pair
                    ? `Запомнить свои профильные предметы ЕНТ: ${c.pair} (сверьте с перечнем на testcenter.kz)`
                    : c.creative
                      ? 'Узнать программу творческих экзаменов: на творческие специальности их сдают в вузе вместо профильных предметов ЕНТ'
                      : 'Узнать на testcenter.kz, какие профильные предметы ЕНТ нужны для вашей специальности',
                  isCompleted: false,
                },
              ]
            : []),
          ...(c.needsCertificate ? [{ id: 'fnd-3', title: 'Заниматься английским регулярно: к выпускному классу нужен уверенный уровень (B2)', isCompleted: hasIelts }] : []),
        ],
      },
      {
        id: 'step-activities',
        title: 'Олимпиады, конкурсы и свои проекты',
        category: 'extracurricular',
        timeFrame: '3-6_months',
        targetDate: 'в течение года',
        description: 'Достижения по своему направлению помогают получить грант и выделяют вас среди абитуриентов с такими же оценками.',
        isKeyMilestone: false,
        guidanceTip: 'Одно дело, доведённое до результата, ценится больше десяти участий «для галочки».',
        subtasks: [
          { id: 'act-1', title: 'Выбрать одну олимпиаду или конкурс по своему направлению (раздел «Олимпиады»)', isCompleted: awards },
          { id: 'act-2', title: 'Сделать один проект или исследование на тему, которая вам интересна', isCompleted: false },
          { id: 'act-3', title: 'Сразу записывать достижения в портфолио — потом трудно вспомнить даты и найти подтверждения', isCompleted: false },
        ],
      },
      {
        id: 'step-shortlist',
        title: 'Знакомство с учебными заведениями',
        category: 'deadlines',
        timeFrame: 'final',
        targetDate: 'до выпускного класса',
        description: 'Список можно менять сколько угодно — он нужен, чтобы понимать требования заранее.',
        isKeyMilestone: true,
        guidanceTip: 'Сравнивайте не только названия: смотрите стоимость, гранты, язык обучения и город.',
        subtasks: [
          { id: 'dl-0', title: 'Добавить в свой список 3–5 заведений из «Подбора»', isCompleted: c.targets.length >= 3 },
          { id: 'sl-2', title: 'Посмотреть требования и стоимость на их официальных сайтах', isCompleted: false },
          { id: 'sl-3', title: 'Сходить на день открытых дверей или онлайн-встречу с приёмной комиссией', isCompleted: false },
        ],
      },
    ];
  }

  const steps: RoadmapStep[] = [];

  // Exams — only those the chosen way really asks for
  const exams: RoadmapSubtask[] = [];
  if (c.usesUnt) {
    exams.push(
      hasUnt
        ? { id: 'ex-3', title: `Сохранить сертификат ЕНТ (${profile.untScore} баллов) — он понадобится при подаче заявления`, isCompleted: true }
        : { id: 'ex-3', title: 'Узнать даты ЕНТ и записаться на сайте testcenter.kz', isCompleted: false },
    );
    exams.push({
      id: 'ex-4',
      title: c.pair
        ? `Решать пробные тесты ЕНТ по профильным предметам: ${c.pair}`
        : c.creative
          ? 'Узнать программу и даты творческих экзаменов на сайте вуза и начать подготовку (портфолио, рисунок, прослушивание)'
          : 'Уточнить на testcenter.kz профильные предметы ЕНТ для вашей специальности и решать пробные тесты',
      isCompleted: false,
    });
  }
  if (c.needsCertificate) {
    exams.push(
      hasIelts
        ? { id: 'ex-1', title: `Проверить, что IELTS ${profile.ieltsScore} проходит пороги заведений из вашего списка`, isCompleted: true }
        : { id: 'ex-1', title: 'Записаться на IELTS (или другой тест, который принимает ваш вуз) и пройти 2–3 пробных теста', isCompleted: false },
    );
  }
  if (c.usesSat) {
    exams.push(
      hasSat
        ? { id: 'ex-2', title: `Отправить результат SAT (${profile.satScore}) в выбранные вузы`, isCompleted: true }
        : { id: 'ex-2', title: c.satRequired ? 'Записаться на ближайшую дату SAT — в вашем списке он обязателен' : 'Узнать, нужен ли SAT вашим вузам; если да — записаться на ближайшую дату', isCompleted: false },
    );
  }
  if (!exams.length) exams.push({ id: 'ex-0', title: 'Узнать на официальных сайтах выбранных заведений, какие экзамены нужны', isCompleted: false });
  const examNames = [c.needsCertificate && 'английский', c.usesSat && 'SAT', c.usesUnt && 'ЕНТ'].filter(Boolean).join(', ');
  steps.push({
    id: 'step-exams',
    title: !c.abroad && c.usesUnt && !c.needsCertificate ? 'ЕНТ и профильные предметы' : examNames ? `Экзамены: ${examNames}` : 'Экзамены',
    category: 'exams',
    timeFrame: 'immediate',
    targetDate: c.abroad ? cal.span(-12, -8) : cal.span(-8, -2),
    description: primary ? requirementLine(primary) : c.abroad ? 'Результаты экзаменов нужны к срокам подачи документов — у зарубежных вузов они наступают за полгода и более до начала учёбы.' : 'В вузы Казахстана и на государственный грант поступают по результатам ЕНТ.',
    isKeyMilestone: true,
    guidanceTip: c.abroad
      ? 'Сроки подачи на стипендии часто раньше основных — результаты экзаменов нужны к ним.'
      : 'Профильные предметы ЕНТ зависят от специальности. Сверьте свою пару с актуальным перечнем на testcenter.kz до регистрации.',
    templateAvailable: true,
    subtasks: exams,
  });

  // Documents
  if (c.abroad) {
    steps.push({
      id: 'step-docs',
      title: 'Документы для зарубежных вузов',
      category: 'documents',
      timeFrame: '1-2_months',
      targetDate: cal.span(-12, -9),
      description: 'Зарубежным вузам нужны оценки за несколько лет с переводом и рекомендации учителей — на подготовку уходит несколько недель.',
      isKeyMilestone: false,
      guidanceTip: 'Переводы и заверение занимают время — начните за два-три месяца до первого срока подачи.',
      templateAvailable: true,
      subtasks: [
        { id: 'doc-1', title: 'Попросить в школе выписку оценок за 9–11 классы с печатью и сделать её перевод', isCompleted: false },
        { id: 'doc-2', title: `Попросить рекомендации у одного-двух учителей${c.subjects.length ? ` — лучше по предметам вашего направления (${c.subjects.slice(0, 2).join(', ')})` : ''}`, isCompleted: false },
        ...(profile.budgetTier === 'grant_only' || profile.budgetTier === 'up_to_5k' ? [{ id: 'doc-3', title: 'Собрать документы о доходах семьи с переводом — их просят при заявке на финансовую помощь', isCompleted: false }] : []),
        { id: 'doc-4', title: 'Собрать дипломы и грамоты в один файл', isCompleted: awards },
      ],
    });
  } else {
    steps.push({
      id: 'step-docs',
      title: 'Документы для приёмной комиссии',
      category: 'documents',
      timeFrame: '3-6_months',
      targetDate: cal.span(-3, -1),
      description: 'Список документов у вузов Казахстана почти одинаковый; оригиналы понадобятся при зачислении.',
      isKeyMilestone: false,
      guidanceTip: 'Медицинскую справку 075/у делайте заранее: летом в поликлиниках очереди.',
      templateAvailable: true,
      subtasks: [
        { id: 'doc-kz-1', title: 'Получить аттестат с приложением (выдают после выпускных экзаменов)', isCompleted: false },
        { id: 'doc-kz-2', title: 'Оформить медицинскую справку 075/у', isCompleted: false },
        { id: 'doc-kz-3', title: 'Сделать фото 3×4 и проверить срок действия удостоверения личности', isCompleted: false },
        { id: 'doc-4', title: 'Собрать дипломы и грамоты — часть вузов учитывает их при зачислении и скидках', isCompleted: awards },
      ],
    });
  }

  // The essay — only where it is asked for
  if (c.abroad) {
    steps.push({
      id: 'step-essay',
      title: 'Мотивационное письмо (эссе)',
      category: 'essay',
      timeFrame: '1-2_months',
      targetDate: cal.span(-11, -9),
      description: 'В эссе вуз хочет увидеть вас, а не список достижений: почему вы выбрали это направление и что уже для этого сделали.',
      isKeyMilestone: true,
      guidanceTip: 'Не пишите общих фраз вроде «с детства мечтал об этой профессии». Расскажите один конкретный случай: что вы сделали, что поняли и почему после этого выбрали своё направление.',
      templateAvailable: true,
      subtasks: [
        { id: 'ess-1', title: `Выбрать историю для начала: случай из жизни, после которого вы выбрали ${c.direction ? `направление «${c.direction}»` : 'своё направление'}`, isCompleted: false },
        { id: 'ess-2', title: 'Написать первый черновик: что произошло → что вы сделали → чему научились → почему этот вуз', isCompleted: false },
        { id: 'ess-3', title: 'Дать прочитать учителю или человеку, который хорошо знает язык, и переписать', isCompleted: false },
      ],
    });
  }

  // Applications
  steps.push({
    id: 'step-deadlines',
    title: c.abroad ? 'Подача документов в выбранные заведения' : 'Выбор вузов и специальностей',
    category: 'deadlines',
    timeFrame: '3-6_months',
    targetDate: c.abroad ? cal.span(-10, -5) : cal.span(-8, -3),
    description: c.abroad
      ? 'У каждого вуза свой срок и свой сайт для подачи. Сроки вашего списка — в задачах ниже и в разделе «Дедлайны».'
      : 'Определитесь со списком до лета: от него зависят профильные предметы ЕНТ и заявка на грант.',
    isKeyMilestone: true,
    guidanceTip: 'Не откладывайте подачу на последний день: сайты приёмных комиссий перед сроком часто перегружены.',
    subtasks: [
      ...own,
      ...(own.length ? [] : [{ id: 'dl-0', title: 'Добавить в свой список 3–5 учебных заведений из «Подбора»', isCompleted: false }]),
      ...(c.abroad
        ? [
            { id: 'dl-a1', title: 'Создать личные кабинеты на сайтах выбранных вузов (или в общей системе подачи страны)', isCompleted: false },
            { id: 'dl-a2', title: 'Проверить у каждого вуза срок подачи на стипендию — он часто раньше основного', isCompleted: false },
          ]
        : [
            { id: 'dl-k1', title: 'Сравнить свой балл с проходными прошлого года по вашим специальностям (их публикуют вузы и МНВО)', isCompleted: false },
            { id: 'dl-k2', title: 'Сходить на день открытых дверей или написать в приёмную комиссию', isCompleted: false },
          ]),
    ],
  });

  // The state grant of Kazakhstan
  if (c.kz) {
    steps.push({
      id: 'step-kz-grants',
      title: 'Конкурс на государственный грант (Казахстан)',
      category: 'deadlines',
      timeFrame: 'final',
      targetDate: cal.span(-2, -2),
      description: 'Заявление на грант подают после основного ЕНТ через eGov. В прошлом цикле приём шёл 13–20 июля — точные даты нового года публикует МНВО.',
      isKeyMilestone: true,
      guidanceTip: 'Первым ставьте вариант, куда хотите больше всего, следом — те, где ваш балл выше прошлогоднего проходного.',
      subtasks: [
        { id: 'kz-1', title: 'Сдать основное ЕНТ и получить сертификат', isCompleted: false },
        { id: 'kz-2', title: 'Выбрать специальности и вузы для заявки на грант (сколько можно указать — в правилах текущего года)', isCompleted: false },
        { id: 'kz-3', title: 'Подать заявление на грант через eGov в сроки приёма', isCompleted: false },
      ],
    });
  }

  return steps;
}

// ---------------------------------------------------------------------------
// 4. The next thing to do

export function getNextAction(roadmap: RoadmapStep[]) {
  for (const step of roadmap) {
    const open = step.subtasks.find((st) => !st.isCompleted);
    if (open) {
      return {
        stepId: step.id,
        stepTitle: step.title,
        taskTitle: open.title,
        taskId: open.id,
        category: step.category,
        deadline: step.targetDate,
        guidanceTip: step.guidanceTip,
        totalTasks: step.subtasks.length,
        completedTasks: step.subtasks.filter((st) => st.isCompleted).length,
      };
    }
  }
  return {
    stepId: 'completed',
    stepTitle: 'Все задачи плана выполнены',
    taskTitle: 'Следить за письмами приёмных комиссий и ждать решений',
    taskId: 'finish',
    category: 'deadlines' as const,
    deadline: '',
    guidanceTip: 'Вы прошли весь план. Если что-то изменится — год, список заведений или направление, — план пересчитается.',
    totalTasks: 1,
    completedTasks: 1,
  };
}
