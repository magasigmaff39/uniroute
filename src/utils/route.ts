// «Мой путь»: the applicant's route from where they are now to the first year of study. Built from the profile
// (grade, goal, regions, budget, majors, scores, the university list) and the decisions kept in the planner.
// Everything here is a pure function, so the page can also compute what would change if a decision changed
// and show it before the applicant confirms.
import type {
  AdmissionAnswer,
  ApplicantProfile,
  ApplicationRecord,
  ApplicationStatus,
  BudgetTier,
  FitTier,
  IntendedMajor,
  RouteDecisionId,
  RouteState,
  RouteStep,
  StudyGoal,
  TargetRegion,
  TaskCategory,
  University,
} from '../types';
import { UNIVERSITY_BY_ID, UNIVERSITY_DATABASE } from '../data/universities';
import { estimateChance, normalizeGpa, buildPrepPlan } from '../../shared/logic/chance.js';
import { opensAdmission, parseRuDeadline } from '../../shared/logic/dates.js';
import { directionFit } from '../../shared/logic/match.js';
import { decodeDirection, encodeDirection } from './direction';

/** A sentence of the route: a dictionary key and its values. */
export interface Reason {
  key: string;
  vars?: Record<string, string | number>;
}

// ---------------------------------------------------------------------------
// Where the applicant is now and which next steps exist from there
// ---------------------------------------------------------------------------

export type LifeStage = 'middle' | 'grade9' | 'senior' | 'college' | 'graduate';

const GRADUATE_GOALS: StudyGoal[] = ['master', 'phd', 'mba'];

export function lifeStage(p: ApplicantProfile): LifeStage {
  if (p.studyGoal && GRADUATE_GOALS.includes(p.studyGoal)) return 'graduate';
  switch (p.grade) {
    case 'grade_7':
    case 'grade_8':
      return 'middle';
    case 'grade_9':
      return 'grade9';
    case 'college':
      return 'college';
    default:
      return 'senior';
  }
}

export const STEP_OPTIONS: Record<LifeStage, RouteStep[]> = {
  middle: ['specialized_school', 'stay_school'],
  grade9: ['stay_school', 'college', 'specialized_school'],
  senior: ['university', 'college', 'foundation'],
  college: ['university_short', 'university', 'work_then_study'],
  graduate: ['master', 'phd', 'mba'],
};

/** The cabinet goal each step leads to (the menu, filters and documents follow the goal). */
export const STEP_GOAL: Record<RouteStep, StudyGoal> = {
  specialized_school: 'school',
  stay_school: 'bachelor',
  college: 'college',
  university: 'bachelor',
  university_short: 'bachelor',
  foundation: 'bachelor',
  work_then_study: 'bachelor',
  master: 'master',
  phd: 'phd',
  mba: 'mba',
};

/** Which institutions the step leads to (filters the list and the suggestions). */
export const STEP_CATEGORY: Record<RouteStep, 'school' | 'college' | 'university'> = {
  specialized_school: 'school',
  stay_school: 'university',
  college: 'college',
  university: 'university',
  university_short: 'university',
  foundation: 'university',
  work_then_study: 'university',
  master: 'university',
  phd: 'university',
  mba: 'university',
};

const abroadChosen = (p: ApplicantProfile) => (p.targetRegions || []).some((r) => r !== 'kazakhstan');
const gpa4 = (p: ApplicantProfile) => normalizeGpa(p.gpa, p.gpaScale);

/** The step the route suggests from the profile, with the reasons it gives. */
export function recommendStep(p: ApplicantProfile): { step: RouteStep; reasons: Reason[] } {
  const stage = lifeStage(p);
  const goal = p.studyGoal;
  switch (stage) {
    case 'graduate':
      return { step: (goal as RouteStep) || 'master', reasons: [{ key: 'route.why.graduateGoal', vars: { goal: goal || 'master' } }] };
    case 'middle':
      if (goal === 'school') return { step: 'specialized_school', reasons: [{ key: 'route.why.goalSchool' }] };
      if (['city', 'republican', 'international'].includes(p.olympiadLevel) || gpa4(p) >= 3.6)
        return { step: 'specialized_school', reasons: [{ key: 'route.why.strongForSpecialized' }, { key: 'route.why.specializedOpens' }] };
      return { step: 'stay_school', reasons: [{ key: 'route.why.stayCalm' }] };
    case 'grade9':
      if (goal === 'college') return { step: 'college', reasons: [{ key: 'route.why.goalCollege' }, { key: 'route.why.collegePractice' }] };
      if (goal === 'school') return { step: 'specialized_school', reasons: [{ key: 'route.why.goalSchool' }] };
      return { step: 'stay_school', reasons: [{ key: 'route.why.bachelorGoal' }, { key: 'route.why.collegeStillOpen' }] };
    case 'college':
      if (abroadChosen(p)) return { step: 'university', reasons: [{ key: 'route.why.abroadFromCollege' }, { key: 'route.why.collegeGradesMatter' }] };
      return { step: 'university_short', reasons: [{ key: 'route.why.shortFromCollege' }, { key: 'route.why.collegeGradesMatter' }] };
    default:
      if (goal === 'college') return { step: 'college', reasons: [{ key: 'route.why.goalCollege' }] };
      return {
        step: 'university',
        reasons: [{ key: 'route.why.seniorUniversity', vars: { year: p.targetYear } }, ...((p.targetRegions || []).includes('europe') ? [{ key: 'route.why.foundationEurope' }] : [])],
      };
  }
}

/** The step in force: the applicant's own choice when it still fits their stage, otherwise the recommendation. */
export function currentStep(p: ApplicantProfile, route: RouteState | undefined): { step: RouteStep; confirmed: boolean; stale: boolean } {
  const options = STEP_OPTIONS[lifeStage(p)];
  if (route?.step && options.includes(route.step)) return { step: route.step, confirmed: true, stale: false };
  return { step: recommendStep(p).step, confirmed: false, stale: Boolean(route?.step) };
}

// ---------------------------------------------------------------------------
// Where to study
// ---------------------------------------------------------------------------

export type WhereMode = 'kz' | 'abroad' | 'both';

export function whereMode(p: ApplicantProfile): WhereMode {
  const regions = p.targetRegions || [];
  const kz = regions.includes('kazakhstan');
  const abroad = regions.some((r) => r !== 'kazakhstan');
  return kz && abroad ? 'both' : abroad ? 'abroad' : 'kz';
}

/** Countries of the knowledge base outside Kazakhstan, grouped by region, most universities first. */
export const COUNTRIES_BY_REGION: Record<Exclude<TargetRegion, 'kazakhstan'>, string[]> = (() => {
  const counts = new Map<string, { region: TargetRegion; n: number }>();
  for (const u of UNIVERSITY_DATABASE) {
    if (u.region === 'kazakhstan' || (u.category && u.category !== 'university')) continue;
    for (const country of u.country.split(' / ')) {
      const prev = counts.get(country);
      counts.set(country, { region: u.region, n: (prev?.n || 0) + 1 });
    }
  }
  const out: Record<Exclude<TargetRegion, 'kazakhstan'>, string[]> = { asia: [], europe: [], usa_canada: [] };
  [...counts.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([country, { region }]) => region !== 'kazakhstan' && out[region as Exclude<TargetRegion, 'kazakhstan'>].push(country));
  return out;
})();

const REGION_OF_COUNTRY = new Map<string, TargetRegion>(Object.entries(COUNTRIES_BY_REGION).flatMap(([region, list]) => list.map((c) => [c, region as TargetRegion] as [string, TargetRegion])));

/** Profile regions for a choice of «where» and countries. */
export function regionsFor(mode: WhereMode, countries: string[]): TargetRegion[] {
  const abroad = Array.from(new Set(countries.map((c) => REGION_OF_COUNTRY.get(c)).filter((r): r is TargetRegion => Boolean(r))));
  if (mode === 'kz') return ['kazakhstan'];
  const foreign = abroad.length ? abroad : (['asia', 'europe', 'usa_canada'] as TargetRegion[]);
  return mode === 'both' ? ['kazakhstan', ...foreign] : foreign;
}

/**
 * A «where» value: `kz`, `abroad:Китай,Южная Корея` (countries picked) or `both@asia,europe` (whole regions).
 * The same string is shown in the history and restores the choice when the applicant returns to it.
 */
export function parseWhere(value: string): { mode: WhereMode; countries: string[]; regions: TargetRegion[] } {
  const [head, regionPart] = value.split('@');
  const [mode, countryPart] = head.split(':') as [WhereMode, string | undefined];
  return {
    mode: (['kz', 'abroad', 'both'] as WhereMode[]).includes(mode) ? mode : 'kz',
    countries: countryPart ? countryPart.split(',').filter(Boolean) : [],
    regions: regionPart ? (regionPart.split(',').filter((r) => ['europe', 'asia', 'usa_canada'].includes(r)) as TargetRegion[]) : [],
  };
}

/** Countries in force: those the applicant picked inside the chosen regions. Empty — every country of the regions. */
export function activeCountries(p: ApplicantProfile, route: RouteState | undefined): string[] {
  const regions = new Set(p.targetRegions || []);
  return (route?.countries || []).filter((c) => {
    const r = REGION_OF_COUNTRY.get(c);
    return r ? regions.has(r) : false;
  });
}

/** Does the university lie where the applicant wants to study? */
export function fitsWhere(u: University, p: ApplicantProfile, countries: string[]): boolean {
  if (!(p.targetRegions || []).includes(u.region)) return false;
  if (u.region === 'kazakhstan' || !countries.length) return true;
  return u.country.split(' / ').some((c) => countries.includes(c));
}

/** A university of the open world list: only the name, country and site are known — nothing is estimated for it. */
export const isWorldUni = (u: University) => u.dataLevel === 'world';

export function fitsBudget(u: University, budget: BudgetTier): boolean {
  if (isWorldUni(u)) return true; // the price is unknown: never flag what we cannot know
  if (budget === 'grant_only') return u.hasFullGrantOrScholarship;
  if (budget === 'up_to_5k') return u.hasFullGrantOrScholarship || u.tuitionUSDPerYear <= 5000;
  if (budget === 'up_to_15k') return u.hasFullGrantOrScholarship || u.tuitionUSDPerYear <= 15000;
  return true;
}

export const fitsMajor = (u: University, majors: IntendedMajor[]) => isWorldUni(u) || !majors.length || u.supportedMajors.some((m) => majors.includes(m));

/** Yearly cost for this applicant: tuition (zero when only a full grant is considered) plus living. */
export function yearlyCost(u: University, budget: BudgetTier): number {
  return (budget === 'grant_only' && u.hasFullGrantOrScholarship ? 0 : u.tuitionUSDPerYear) + u.livingCostUSDPerYear;
}

// ---------------------------------------------------------------------------
// What decides admission — by kind of institution (qualitative, never invented percentages)
// ---------------------------------------------------------------------------

export type InstitutionKind = 'kz_school' | 'kz_college' | 'kz_university' | 'usa' | 'canada' | 'europe' | 'china' | 'korea' | 'asia_other' | 'abroad_college';
export type Weight = 'decisive' | 'important' | 'counts' | 'rarely';

export const DECIDES: Record<InstitutionKind, { factor: string; weight: Weight }[]> = {
  kz_school: [
    { factor: 'entrance', weight: 'decisive' },
    { factor: 'grades', weight: 'counts' },
    { factor: 'olympiads', weight: 'counts' },
    { factor: 'interview', weight: 'counts' },
  ],
  kz_college: [
    { factor: 'certificate', weight: 'decisive' },
    { factor: 'creativeExam', weight: 'important' },
    { factor: 'olympiads', weight: 'rarely' },
    { factor: 'essay', weight: 'rarely' },
  ],
  kz_university: [
    { factor: 'unt', weight: 'decisive' },
    { factor: 'creativeExam', weight: 'important' },
    { factor: 'certificate', weight: 'counts' },
    { factor: 'olympiads', weight: 'counts' },
    { factor: 'essay', weight: 'rarely' },
  ],
  usa: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'essay', weight: 'important' },
    { factor: 'activities', weight: 'important' },
    { factor: 'recommendations', weight: 'important' },
    { factor: 'sat', weight: 'counts' },
    { factor: 'english', weight: 'counts' },
  ],
  canada: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'english', weight: 'important' },
    { factor: 'supplement', weight: 'counts' },
    { factor: 'activities', weight: 'counts' },
  ],
  europe: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'english', weight: 'important' },
    { factor: 'motivation', weight: 'counts' },
    { factor: 'entranceTest', weight: 'counts' },
  ],
  china: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'language', weight: 'important' },
    { factor: 'studyPlan', weight: 'important' },
    { factor: 'entranceTest', weight: 'counts' },
    { factor: 'olympiads', weight: 'counts' },
  ],
  korea: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'language', weight: 'important' },
    { factor: 'studyPlan', weight: 'important' },
    { factor: 'recommendations', weight: 'counts' },
    { factor: 'interview', weight: 'counts' },
  ],
  asia_other: [
    { factor: 'grades', weight: 'decisive' },
    { factor: 'english', weight: 'important' },
    { factor: 'sat', weight: 'counts' },
    { factor: 'essay', weight: 'counts' },
  ],
  abroad_college: [
    { factor: 'certificate', weight: 'decisive' },
    { factor: 'english', weight: 'important' },
    { factor: 'essay', weight: 'rarely' },
  ],
};

export function kindOf(u: University): InstitutionKind {
  if (u.region === 'kazakhstan') return u.category === 'school' ? 'kz_school' : u.category === 'college' ? 'kz_college' : 'kz_university';
  if (u.category === 'college') return 'abroad_college';
  if (u.country === 'США') return 'usa';
  if (u.country === 'Канада') return 'canada';
  if (u.country === 'Китай') return 'china';
  if (u.country === 'Южная Корея') return 'korea';
  return u.region === 'europe' ? 'europe' : 'asia_other';
}

const COUNTRY_KIND: Record<string, InstitutionKind> = { США: 'usa', Канада: 'canada', Китай: 'china', 'Южная Корея': 'korea' };

/** Kinds of institutions the route leads to: from the list, or — while it is empty — from the decisions. */
export function routeKinds(p: ApplicantProfile, step: RouteStep, countries: string[], list: University[]): InstitutionKind[] {
  const fromList = list.map(kindOf);
  if (fromList.length) return Array.from(new Set(fromList));
  const category = STEP_CATEGORY[step];
  if (category === 'school') return ['kz_school'];
  if (category === 'college') return abroadChosen(p) && !(p.targetRegions || []).includes('kazakhstan') ? ['abroad_college'] : ['kz_college'];
  const kinds: InstitutionKind[] = [];
  const regions = p.targetRegions || [];
  if (regions.includes('kazakhstan')) kinds.push('kz_university');
  if (countries.length) countries.forEach((c) => kinds.push(COUNTRY_KIND[c] || (REGION_OF_COUNTRY.get(c) === 'europe' ? 'europe' : 'asia_other')));
  else {
    if (regions.includes('usa_canada')) kinds.push('usa', 'canada');
    if (regions.includes('europe')) kinds.push('europe');
    if (regions.includes('asia')) kinds.push('china', 'korea', 'asia_other');
  }
  return Array.from(new Set(kinds));
}

// ---------------------------------------------------------------------------
// Exams the route needs
// ---------------------------------------------------------------------------

export type ExamId = 'unt' | 'ielts' | 'sat' | 'hsk' | 'topik' | 'french' | 'creative' | 'special_pedagogy' | 'school_entrance' | 'college_entrance' | 'internal' | 'kt_master' | 'gre_gmat';

export interface ExamNeed {
  id: ExamId;
  /** required — the route does not work without it; optional — some programmes or a stronger application; later — the next step */
  level: 'required' | 'optional' | 'later';
  /** done — the score meets the target; gap — a score below the target; todo — not taken yet */
  status: 'done' | 'gap' | 'todo';
  current?: string;
  target?: string;
  /** Universities of the list that ask for it */
  universities: string[];
  /** Preparation sized to the gap (IELTS, SAT, UNT) */
  weeks?: number;
  hoursPerWeek?: number;
  milestones?: string[];
  category: TaskCategory;
}

/** Profile subjects of the national test that usually go with a major (check the current list on testcenter.kz). */
export const UNT_SUBJECTS: Record<IntendedMajor, string> = {
  cs_ai: 'route.unt.mathInf',
  software_eng: 'route.unt.mathInf',
  data_science: 'route.unt.mathInf',
  robotics: 'route.unt.mathPhys',
  engineering: 'route.unt.mathPhys',
  business_finance: 'route.unt.mathGeo',
  economics: 'route.unt.mathGeo',
  medicine_bio: 'route.unt.bioChem',
  international_law: 'route.unt.law',
  media_design: 'route.unt.creative',
  natural_sciences: 'route.unt.sciences',
  humanities: 'route.unt.humanities',
  education: 'route.unt.education',
  linguistics: 'route.unt.languages',
};

const maxOf = (values: number[]) => (values.length ? Math.max(...values) : null);

function examStatus(has: boolean, score: number | undefined, target: number | null): ExamNeed['status'] {
  if (!has || score === undefined || score === null) return 'todo';
  return target === null || score >= target ? 'done' : 'gap';
}

export function routeExams(p: ApplicantProfile, step: RouteStep, countries: string[], list: University[]): ExamNeed[] {
  const out: ExamNeed[] = [];
  const regions = p.targetRegions || [];
  const majors = p.targetMajors || [];
  const category = STEP_CATEGORY[step];
  const add = (need: ExamNeed) => out.push(need);
  const kzList = list.filter((u) => u.region === 'kazakhstan' && (u.category || 'university') === 'university');
  const abroadList = list.filter((u) => u.region !== 'kazakhstan');

  if (step === 'specialized_school') {
    add({ id: 'school_entrance', level: 'required', status: 'todo', universities: list.filter((u) => u.category === 'school').map((u) => u.id), category: 'other' });
    return out;
  }
  if (step === 'college') {
    const creative = majors.includes('media_design') || majors.includes('education');
    add({ id: 'college_entrance', level: creative ? 'required' : 'optional', status: 'todo', universities: list.filter((u) => u.category === 'college').map((u) => u.id), category: 'other' });
    return out;
  }
  if (step === 'master' || step === 'phd' || step === 'mba') {
    if (regions.includes('kazakhstan')) add({ id: 'kt_master', level: 'required', status: 'todo', universities: kzList.map((u) => u.id), category: 'other' });
    if (abroadChosen(p) || abroadList.length) {
      const target = maxOf(abroadList.map((u) => u.minIelts)) ?? 6.5;
      add({ id: 'ielts', level: 'required', status: examStatus(p.hasIelts, p.ieltsScore, target), current: p.hasIelts && p.ieltsScore ? String(p.ieltsScore) : undefined, target: target.toFixed(1), universities: abroadList.map((u) => u.id), category: 'ielts' });
      add({ id: 'gre_gmat', level: step === 'mba' ? 'required' : 'optional', status: 'todo', universities: [], category: 'other' });
    }
    return out;
  }

  // University (or school now, university later): the national test, languages, the university's own tests.
  const later = step === 'stay_school';
  const level = (lv: ExamNeed['level']): ExamNeed['level'] => (later ? 'later' : lv);
  const wantsKz = regions.includes('kazakhstan') || kzList.length > 0;
  if (wantsKz && category === 'university') {
    // Creative majors take the mandatory part of the national test plus creative exams, so the test stays required.
    const target = maxOf(kzList.filter((u) => u.minUnt).map((u) => u.minUnt as number)) ?? (kzList.length ? null : 65);
    const plan = target !== null && !later ? buildPrepPlan('UNT', (p.hasUnt && p.untScore) || 60, Math.min(140, target + 15)) : null;
    add({
      id: 'unt',
      level: level('required'),
      status: examStatus(p.hasUnt, p.untScore, target),
      current: p.hasUnt && p.untScore ? String(p.untScore) : undefined,
      target: target !== null ? String(target) : undefined,
      universities: kzList.filter((u) => u.minUnt).map((u) => u.id),
      weeks: plan?.weeks,
      hoursPerWeek: plan?.hoursPerWeek,
      milestones: plan?.milestones,
      category: 'unt',
    });
    if (majors.includes('media_design')) add({ id: 'creative', level: level('required'), status: 'todo', universities: kzList.filter((u) => u.supportedMajors.includes('media_design')).map((u) => u.id), category: 'other' });
    if (majors.includes('education')) add({ id: 'special_pedagogy', level: level('required'), status: 'todo', universities: kzList.filter((u) => u.supportedMajors.includes('education')).map((u) => u.id), category: 'other' });
  }

  if (abroadChosen(p) || abroadList.length) {
    // Thresholds come only from universities UniRoute knows; a world-list university has none to read.
    const englishList = abroadList.filter((u) => u.id !== 'umontreal' && !isWorldUni(u));
    const target = maxOf(englishList.map((u) => u.minIelts)) ?? 6.0;
    const plan = !later ? buildPrepPlan('IELTS', (p.hasIelts && p.ieltsScore) || 5.0, target + 0.5) : null;
    add({
      id: 'ielts',
      level: level('required'),
      status: examStatus(p.hasIelts, p.ieltsScore, target),
      current: p.hasIelts && p.ieltsScore ? String(p.ieltsScore) : undefined,
      target: target.toFixed(1),
      universities: englishList.map((u) => u.id),
      weeks: plan?.weeks,
      hoursPerWeek: plan?.hoursPerWeek,
      milestones: plan?.milestones,
      category: 'ielts',
    });
    const satUnis = abroadList.filter((u) => u.minSat && u.admissions?.testPolicy !== 'blind');
    if (satUnis.length) {
      const required = satUnis.some((u) => u.admissions?.testPolicy === 'required');
      const target = maxOf(satUnis.map((u) => u.minSat as number)) as number;
      const plan = !later ? buildPrepPlan('SAT', (p.hasSat && p.satScore) || 1100, Math.min(1600, target + 60)) : null;
      add({
        id: 'sat',
        level: level(required ? 'required' : 'optional'),
        status: examStatus(p.hasSat, p.satScore, target),
        current: p.hasSat && p.satScore ? String(p.satScore) : undefined,
        target: String(target),
        universities: satUnis.map((u) => u.id),
        weeks: plan?.weeks,
        hoursPerWeek: plan?.hoursPerWeek,
        milestones: plan?.milestones,
        category: 'sat',
      });
    }
    const chinese = abroadList.filter((u) => u.country === 'Китай');
    if (chinese.length || countries.includes('Китай')) add({ id: 'hsk', level: level('optional'), status: 'todo', target: 'HSK 4–5', universities: chinese.map((u) => u.id), category: 'other' });
    const korean = abroadList.filter((u) => u.country === 'Южная Корея');
    if (korean.length || countries.includes('Южная Корея')) add({ id: 'topik', level: level('optional'), status: 'todo', target: 'TOPIK 3–4', universities: korean.map((u) => u.id), category: 'other' });
    if (abroadList.some((u) => u.id === 'umontreal')) add({ id: 'french', level: level('required'), status: 'todo', target: 'B2', universities: ['umontreal'], category: 'other' });
  }

  const internal = list.filter((u) => u.admissions?.testPolicy === 'internal_exam' && (u.category || 'university') === 'university');
  if (internal.length) add({ id: 'internal', level: level('required'), status: 'todo', universities: internal.map((u) => u.id), category: 'other' });
  return out;
}

// ---------------------------------------------------------------------------
// The university list: balance, fit with the decisions, suggestions
// ---------------------------------------------------------------------------

export interface ListItem {
  uni: University;
  /** false — a world-list university: no chance is estimated, `probability` and `tier` mean nothing */
  known: boolean;
  probability: number;
  tier: FitTier;
  where: boolean;
  budget: boolean;
  major: boolean;
  level: boolean;
  deadline: string | null;
  daysLeft: number | null;
}

export interface ListAnalysis {
  items: ListItem[];
  counts: Record<FitTier, number>;
  /** Universities that no longer fit a decision (region, budget, major or level) */
  misfits: ListItem[];
  advice: Reason[];
  suggestions: { uni: University; probability: number; tier: FitTier; why: 'safety' | 'target' | 'dream' }[];
}

const DAY = 86_400_000;

/** How many places a balanced list needs: a safe, a target and a reach university; one school or college is enough. */
export const LIST_TARGET: Record<'school' | 'college' | 'university', number> = { school: 1, college: 1, university: 3 };

/** The nearest deadline of an institution that has not passed yet (early round first), as ISO. The day admission opens is not one. */
export function nextDeadline(u: University, today = new Date()): { iso: string | null; daysLeft: number | null; passed: boolean } {
  const dates = [opensAdmission(u.earlyDeadline) ? null : u.earlyDeadline, u.regularDeadline].map((s) => parseRuDeadline(s)).filter((d): d is Date => Boolean(d));
  if (!dates.length) return { iso: null, daysLeft: null, passed: false };
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const upcoming = dates.filter((d) => d.getTime() >= start).sort((a, b) => a.getTime() - b.getTime());
  const pick = upcoming[0] || dates.sort((a, b) => b.getTime() - a.getTime())[0];
  return { iso: pick.toISOString().slice(0, 10), daysLeft: Math.round((pick.getTime() - start) / DAY), passed: !upcoming.length };
}

export function analyzeList(p: ApplicantProfile, route: RouteState | undefined, step: RouteStep, countries: string[]): ListAnalysis {
  const category = STEP_CATEGORY[step];
  const majors = p.targetMajors || [];
  const items: ListItem[] = (p.targetUniversityIds || [])
    .map((id) => UNIVERSITY_BY_ID.get(id))
    .filter((u): u is University => Boolean(u))
    .map((uni) => {
      const known = !isWorldUni(uni);
      // No estimate for a world-list university: the model would only see empty thresholds.
      const chance = known ? estimateChance(p, uni) : { probability: 0, tier: 'Target' as FitTier };
      const d = nextDeadline(uni);
      return {
        uni,
        known,
        probability: chance.probability,
        tier: chance.tier,
        where: fitsWhere(uni, p, countries),
        budget: fitsBudget(uni, p.budgetTier),
        major: isWorldUni(uni) || !majors.length || directionFit(p, uni) > 0,
        level: (uni.category || 'university') === category,
        deadline: d.iso,
        daysLeft: d.daysLeft,
      };
    });
  const counts: Record<FitTier, number> = { Safety: 0, Target: 0, Dream: 0 };
  items.forEach((it) => it.known && counts[it.tier]++);
  const misfits = items.filter((it) => !it.where || !it.budget || !it.level);

  const advice: Reason[] = [];
  const wanted = LIST_TARGET[category];
  if (!items.length) advice.push(category === 'university' ? { key: 'route.list.advice.empty', vars: { n: wanted } } : { key: 'route.list.advice.emptyOne' });
  else {
    if (misfits.length) advice.push({ key: 'route.list.advice.misfit', vars: { n: misfits.length } });
    if (!counts.Safety) advice.push({ key: 'route.list.advice.noSafety' });
    if (counts.Dream >= 3 && counts.Target + counts.Safety < 2) advice.push({ key: 'route.list.advice.tooRisky' });
    if (items.length < wanted) advice.push({ key: 'route.list.advice.short', vars: { n: wanted - items.length } });
    if (!advice.length) advice.push({ key: 'route.list.advice.balanced' });
  }

  // Candidates that fit every decision, to fill the missing tiers.
  const inList = new Set(p.targetUniversityIds || []);
  // Institutions that name the chosen profession come before those that only share its broad major.
  const candidates = UNIVERSITY_DATABASE.filter((u) => !inList.has(u.id) && (u.category || 'university') === category && fitsWhere(u, p, countries) && fitsBudget(u, p.budgetTier) && (!majors.length || directionFit(p, u) > 0))
    .map((uni) => ({ uni, level: majors.length ? directionFit(p, uni) : 2, ...estimateChance(p, uni) }))
    .sort((a, b) => b.level - a.level || b.probability - a.probability);
  const suggestions: ListAnalysis['suggestions'] = [];
  // Within a tier the highest chance comes first (for a dream — the most reachable one).
  const take = (tier: FitTier, why: 'safety' | 'target' | 'dream', n: number) => {
    candidates
      .filter((c) => c.tier === tier && !suggestions.some((s) => s.uni.id === c.uni.id))
      .slice(0, n)
      .forEach((c) => suggestions.push({ uni: c.uni, probability: c.probability, tier: c.tier, why }));
  };
  if (!counts.Safety) take('Safety', 'safety', 2);
  if (!counts.Target) take('Target', 'target', 2);
  if (!items.length) take('Dream', 'dream', 1);
  if (suggestions.length < 3 && items.length < wanted) {
    take('Target', 'target', 3 - suggestions.length);
    take('Safety', 'safety', 3 - suggestions.length);
  }
  return { items, counts, misfits, advice, suggestions: suggestions.slice(0, 4) };
}

/** Main university and plan B in force, or what the route suggests. */
export function primaryAndBackups(analysis: ListAnalysis, route: RouteState | undefined): { primary: ListItem | null; backups: ListItem[]; suggestedPrimary: ListItem | null; suggestedBackups: ListItem[] } {
  const byId = new Map(analysis.items.map((it) => [it.uni.id, it]));
  const primary = route?.primaryId ? byId.get(route.primaryId) || null : null;
  const backups = (route?.backupIds || []).map((id) => byId.get(id)).filter((x): x is ListItem => Boolean(x) && x!.uni.id !== primary?.uni.id);
  // Suggestions rest on estimated chances, so they come from the universities UniRoute knows.
  const estimated = analysis.items.filter((it) => it.known);
  const fitting = estimated.filter((it) => it.where && it.budget && it.level);
  const pool = fitting.length ? fitting : estimated;
  const suggestedPrimary = [...pool].filter((it) => it.tier === 'Target').sort((a, b) => b.probability - a.probability)[0] || [...pool].sort((a, b) => b.probability - a.probability)[0] || null;
  const suggestedBackups = [...pool].filter((it) => it.uni.id !== (primary || suggestedPrimary)?.uni.id).sort((a, b) => b.probability - a.probability).slice(0, 2);
  return { primary, backups, suggestedPrimary, suggestedBackups };
}

// ---------------------------------------------------------------------------
// Applications
// ---------------------------------------------------------------------------

export const APPLICATION_FLOW: ApplicationStatus[] = ['planning', 'preparing', 'submitted', 'verified', 'exam', 'waiting'];
export const APPLICATION_OUTCOMES: ApplicationStatus[] = ['accepted', 'waitlist', 'rejected', 'enrolled'];
const RANK: Record<ApplicationStatus, number> = { planning: 0, preparing: 1, submitted: 2, verified: 3, exam: 4, waiting: 5, waitlist: 6, rejected: 6, accepted: 7, enrolled: 8 };
export const statusRank = (s: ApplicationStatus) => RANK[s];

export function applicationOf(route: RouteState | undefined, id: string): ApplicationRecord {
  return route?.applications?.[id] || { status: 'planning', channel: 'unknown', updatedAt: '' };
}

// ---------------------------------------------------------------------------
// Stages of the route
// ---------------------------------------------------------------------------

export type StageId = 'decide' | 'exams' | 'list' | 'documents' | 'apply' | 'results' | 'after';
export interface Stage {
  id: StageId;
  status: 'done' | 'current' | 'upcoming';
  progress?: [number, number];
}

export interface RouteInput {
  profile: ApplicantProfile;
  route: RouteState | undefined;
  docs: { required: number; uploadedRequired: number; percent: number } | null;
}

export interface RouteView {
  stage: LifeStage;
  step: RouteStep;
  confirmed: boolean;
  stale: boolean;
  recommendation: { step: RouteStep; reasons: Reason[] };
  countries: string[];
  list: ListAnalysis;
  primary: ReturnType<typeof primaryAndBackups>;
  exams: ExamNeed[];
  kinds: InstitutionKind[];
  stages: Stage[];
  current: StageId | null;
  trajectory: Reason[];
  planB: Reason[];
}

export function buildRoute({ profile: p, route, docs }: RouteInput): RouteView {
  const stage = lifeStage(p);
  const { step, confirmed, stale } = currentStep(p, route);
  const countries = activeCountries(p, route);
  const list = analyzeList(p, route, step, countries);
  const primary = primaryAndBackups(list, route);
  // Exams and «what decides» follow the universities that still fit the decisions (place and level of study).
  const listUnis = list.items.filter((it) => it.where && it.level).map((it) => it.uni);
  const exams = routeExams(p, step, countries, listUnis);
  const kinds = routeKinds(p, step, countries, listUnis);
  const category = STEP_CATEGORY[step];

  const required = exams.filter((e) => e.level === 'required');
  const ranks = list.items.map((it) => statusRank(applicationOf(route, it.uni.id).status));
  const submitted = ranks.filter((r) => r >= RANK.submitted).length;
  const accepted = list.items.some((it) => ['accepted', 'enrolled'].includes(applicationOf(route, it.uni.id).status));
  const enrolled = list.items.some((it) => applicationOf(route, it.uni.id).status === 'enrolled');
  const wanted = LIST_TARGET[category];

  const done: Record<StageId, boolean> = {
    decide: confirmed && (p.targetRegions || []).length > 0 && (p.targetMajors || []).length > 0,
    exams: required.every((e) => e.status === 'done'),
    list: list.items.length >= wanted && Boolean(primary.primary),
    documents: Boolean(docs && docs.required > 0 && docs.uploadedRequired >= docs.required),
    apply: list.items.length > 0 && submitted === list.items.length,
    results: accepted,
    after: enrolled,
  };
  const order: StageId[] = ['decide', 'exams', 'list', 'documents', 'apply', 'results', 'after'];
  const current = order.find((id) => !done[id]) || null;
  const progress: Partial<Record<StageId, [number, number]>> = {
    exams: required.length ? [required.filter((e) => e.status === 'done').length, required.length] : undefined,
    list: [Math.min(list.items.length, wanted), wanted],
    documents: docs && docs.required ? [docs.uploadedRequired, docs.required] : undefined,
    apply: list.items.length ? [submitted, list.items.length] : undefined,
  };
  const stages: Stage[] = order.map((id) => ({ id, status: done[id] ? 'done' : id === current ? 'current' : 'upcoming', progress: progress[id] }));

  return {
    stage,
    step,
    confirmed,
    stale,
    recommendation: recommendStep(p),
    countries,
    list,
    primary,
    exams,
    kinds,
    stages,
    current,
    trajectory: trajectoryOf(p, stage, step),
    planB: planBOf(p, step),
  };
}

/** The route in years: where the applicant is, the next steps and what comes after them. */
export function trajectoryOf(p: ApplicantProfile, stage: LifeStage, step: RouteStep): Reason[] {
  const now: Reason = { key: `route.traj.now.${stage}` };
  const year = p.targetYear;
  switch (step) {
    case 'specialized_school':
      return [now, { key: 'route.traj.entranceTest' }, { key: 'route.traj.specialized' }, { key: 'route.traj.untIelts' }, { key: 'route.traj.university' }];
    case 'stay_school':
      return [now, { key: stage === 'middle' ? 'route.traj.schoolToEleven' : 'route.traj.school10_11' }, { key: 'route.traj.untIelts' }, { key: 'route.traj.university' }, { key: 'route.traj.career' }];
    case 'college':
      return stage === 'senior'
        ? [now, { key: 'route.traj.collegeAfter11' }, { key: 'route.traj.collegeDiploma' }, { key: 'route.traj.workOrShort' }]
        : [now, { key: 'route.traj.collegeAfter9' }, { key: 'route.traj.collegeDiploma' }, { key: 'route.traj.workOrShort' }];
    case 'university':
      return stage === 'college'
        ? [now, { key: 'route.traj.collegeDiploma' }, { key: 'route.traj.examsApply' }, { key: 'route.traj.universityFull' }, { key: 'route.traj.career' }]
        : [now, { key: 'route.traj.examsApply' }, { key: 'route.traj.universityFrom', vars: { year } }, { key: 'route.traj.career' }];
    case 'university_short':
      return [now, { key: 'route.traj.collegeDiploma' }, { key: 'route.traj.shortTest' }, { key: 'route.traj.universityShort' }, { key: 'route.traj.career' }];
    case 'foundation':
      return [now, { key: 'route.traj.foundation' }, { key: 'route.traj.universityAfterFoundation' }, { key: 'route.traj.career' }];
    case 'work_then_study':
      return [now, { key: 'route.traj.collegeDiploma' }, { key: 'route.traj.work' }, { key: 'route.traj.universityPart' }, { key: 'route.traj.career' }];
    case 'master':
      return [now, { key: 'route.traj.gradExams' }, { key: 'route.traj.master' }, { key: 'route.traj.careerOrPhd' }];
    case 'phd':
      return [now, { key: 'route.traj.supervisor' }, { key: 'route.traj.phd' }, { key: 'route.traj.research' }];
    case 'mba':
      return [now, { key: 'route.traj.gmat' }, { key: 'route.traj.mba' }, { key: 'route.traj.careerUp' }];
  }
}

/** What to do if the main plan does not work out — so a refusal is a turn of the route, not its end. */
export function planBOf(p: ApplicantProfile, step: RouteStep): Reason[] {
  const kz = (p.targetRegions || []).includes('kazakhstan');
  const abroad = abroadChosen(p);
  switch (step) {
    case 'specialized_school':
      return [{ key: 'route.b.stayStrong' }, { key: 'route.b.retryNextYear' }];
    case 'stay_school':
      return [{ key: 'route.b.collegeLater' }, { key: 'route.b.olympiadsNow' }];
    case 'college':
      return [{ key: 'route.b.collegePaid' }, { key: 'route.b.otherCollege' }, { key: 'route.b.school10' }];
    case 'university_short':
      return [{ key: 'route.b.fullBachelor' }, { key: 'route.b.paidShort' }, { key: 'route.b.workFirst' }];
    case 'work_then_study':
      return [{ key: 'route.b.partTime' }, { key: 'route.b.employer' }];
    case 'master':
    case 'phd':
    case 'mba':
      return [{ key: 'route.b.gradOther' }, { key: 'route.b.gradWork' }];
    default:
      return [
        ...(kz ? [{ key: 'route.b.paid' }, { key: 'route.b.safety' }, { key: 'route.b.retake' }] : []),
        ...(abroad ? [{ key: 'route.b.otherScholarship' }, ...(kz ? [] : [{ key: 'route.b.kzParallel' }]), { key: 'route.b.foundation' }] : []),
        { key: 'route.b.nextYear' },
      ];
  }
}

// ---------------------------------------------------------------------------
// Changing a decision: what it would change, before the applicant confirms
// ---------------------------------------------------------------------------

export interface DecisionPatch {
  profile: Partial<ApplicantProfile>;
  route: Partial<RouteState>;
}

/** History value of a decision as it stands now (compared and shown in the log). */
export function decisionValue(decision: RouteDecisionId, p: ApplicantProfile, route: RouteState | undefined): string {
  switch (decision) {
    case 'step':
      return currentStep(p, route).step;
    case 'where': {
      const countries = activeCountries(p, route);
      const mode = whereMode(p);
      if (countries.length) return `${mode}:${countries.join(',')}`;
      // No countries picked: keep the regions, so returning to this value restores exactly them.
      const regions = (p.targetRegions || []).filter((r) => r !== 'kazakhstan');
      return mode !== 'kz' && regions.length ? `${mode}@${regions.join(',')}` : mode;
    }
    case 'funding':
      return p.budgetTier;
    case 'major':
      return encodeDirection(p);
    case 'primary':
      return route?.primaryId || '';
  }
}

/** Turns a history value back into the profile / route fields it stands for. */
export function patchFor(decision: RouteDecisionId, value: string): DecisionPatch {
  switch (decision) {
    case 'step':
      return { profile: {}, route: { step: value as RouteStep } };
    case 'where': {
      const { mode, countries, regions } = parseWhere(value);
      const targetRegions = regions.length ? (mode === 'both' ? (['kazakhstan', ...regions] as TargetRegion[]) : regions) : regionsFor(mode, countries);
      return { profile: { targetRegions }, route: { countries } };
    }
    case 'funding':
      return { profile: { budgetTier: value as BudgetTier }, route: {} };
    case 'major':
      return { profile: decodeDirection(value), route: {} };
    case 'primary':
      return { profile: {}, route: { primaryId: value || null } };
  }
}

export interface RouteDiff {
  step?: [RouteStep, RouteStep];
  goal?: [StudyGoal | undefined, StudyGoal];
  examsAdded: ExamId[];
  examsRemoved: ExamId[];
  kindsAdded: InstitutionKind[];
  kindsRemoved: InstitutionKind[];
  /** Universities of the list that stop fitting / start fitting */
  newMisfits: string[];
  fixedMisfits: string[];
  cost: { before: [number, number] | null; after: [number, number] | null };
  trajectoryChanged: boolean;
  nothing: boolean;
}

/** Yearly cost range of the route: the fitting universities of the list, or — while there are none — the candidates. */
export function costRange(p: ApplicantProfile, view: RouteView): [number, number] | null {
  // Costs of world-list universities are unknown: they are left out rather than counted as zero.
  const fitting = view.list.items.filter((it) => it.known && it.where && it.budget && it.level).map((it) => it.uni);
  const pool = fitting.length
    ? fitting
    : UNIVERSITY_DATABASE.filter((u) => (u.category || 'university') === STEP_CATEGORY[view.step] && fitsWhere(u, p, view.countries) && fitsBudget(u, p.budgetTier) && fitsMajor(u, p.targetMajors || [])).slice(0, 30);
  if (!pool.length) return null;
  const costs = pool.map((u) => yearlyCost(u, p.budgetTier));
  return [Math.min(...costs), Math.max(...costs)];
}

/** What changes in the route if a decision takes a new value. */
export function previewDecision(input: RouteInput, decision: RouteDecisionId, value: string): { diff: RouteDiff; patch: DecisionPatch; after: RouteView } {
  const before = buildRoute(input);
  const patch = patchFor(decision, value);
  const nextProfile = { ...input.profile, ...patch.profile } as ApplicantProfile;
  const nextRoute: RouteState = { ...(input.route || {}), ...patch.route };
  if (decision === 'step') nextProfile.studyGoal = STEP_GOAL[value as RouteStep];
  const after = buildRoute({ profile: nextProfile, route: nextRoute, docs: input.docs });

  const ids = (v: RouteView) => new Set(v.exams.filter((e) => e.level !== 'later').map((e) => e.id));
  const a = ids(before);
  const b = ids(after);
  const misfitIds = (v: RouteView) => new Set(v.list.misfits.map((m) => m.uni.id));
  const ma = misfitIds(before);
  const mb = misfitIds(after);
  const goalBefore = input.profile.studyGoal;
  const goalAfter = decision === 'step' ? STEP_GOAL[value as RouteStep] : goalBefore;
  const trajectoryChanged = JSON.stringify(before.trajectory) !== JSON.stringify(after.trajectory);
  const diff: RouteDiff = {
    step: before.step !== after.step ? [before.step, after.step] : undefined,
    goal: goalAfter && goalAfter !== (goalBefore || 'bachelor') ? [goalBefore, goalAfter] : undefined,
    examsAdded: [...b].filter((x) => !a.has(x)),
    examsRemoved: [...a].filter((x) => !b.has(x)),
    kindsAdded: after.kinds.filter((k) => !before.kinds.includes(k)),
    kindsRemoved: before.kinds.filter((k) => !after.kinds.includes(k)),
    newMisfits: [...mb].filter((x) => !ma.has(x)),
    fixedMisfits: [...ma].filter((x) => !mb.has(x)),
    cost: { before: costRange(input.profile, before), after: costRange(nextProfile, after) },
    trajectoryChanged,
    nothing: false,
  };
  const sameCost = JSON.stringify(diff.cost.before) === JSON.stringify(diff.cost.after);
  diff.nothing = !diff.step && !diff.goal && !diff.examsAdded.length && !diff.examsRemoved.length && !diff.kindsAdded.length && !diff.kindsRemoved.length && !diff.newMisfits.length && !diff.fixedMisfits.length && sameCost && !trajectoryChanged;
  return { diff, patch, after };
}

// ---------------------------------------------------------------------------
// Checking information: questions for the admissions office and answers that disagree
// ---------------------------------------------------------------------------

/** Questions worth asking every admissions office — the ones applicants most often learn about too late. */
export const CLARIFY_TOPICS = ['submission', 'grant_paid', 'exams', 'achievements', 'threshold', 'documents', 'deadlines', 'cost', 'dorm', 'results', 'short_program', 'language'] as const;
export type ClarifyTopic = (typeof CLARIFY_TOPICS)[number];

/** Topics that matter for a university and the applicant's step. */
export function topicsFor(u: University | null, step: RouteStep): ClarifyTopic[] {
  return CLARIFY_TOPICS.filter((topic) => {
    if (topic === 'short_program') return step === 'university_short';
    if (topic === 'grant_paid') return !u || u.region === 'kazakhstan';
    if (topic === 'language') return !u || u.region !== 'kazakhstan';
    if (topic === 'dorm') return !u || u.category !== 'school';
    return true;
  });
}

const words = (s: string) => new Set(s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length >= 3));

/** Two answers say the same thing when most of their words coincide (or one contains the other). */
export function sameAnswer(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return a.trim().toLowerCase() === b.trim().toLowerCase();
  const common = [...x].filter((w) => y.has(w)).length;
  return common / new Set([...x, ...y]).size >= 0.5 || common === Math.min(x.size, y.size);
}

export interface AnswerGroup {
  key: string;
  universityId: string | null;
  topic: string;
  answers: AdmissionAnswer[];
  /** The answers disagree and nothing written settles it */
  conflict: boolean;
  /** Answers disagree, but one of them is confirmed in writing */
  resolved: boolean;
  confirmed: AdmissionAnswer | null;
}

export function groupAnswers(answers: AdmissionAnswer[]): AnswerGroup[] {
  const map = new Map<string, AdmissionAnswer[]>();
  for (const a of answers) {
    const key = `${a.universityId || 'general'}::${a.topic}`;
    map.set(key, [...(map.get(key) || []), a]);
  }
  return [...map.entries()].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
    const disagree = sorted.some((a, i) => sorted.slice(i + 1).some((b) => !sameAnswer(a.answer, b.answer)));
    const written = sorted.find((a) => a.written) || null;
    return { key, universityId: sorted[0].universityId, topic: sorted[0].topic, answers: sorted, conflict: disagree && !written, resolved: disagree && Boolean(written), confirmed: written || (disagree ? null : sorted[0]) };
  });
}

// ---------------------------------------------------------------------------
// Freshness of a record
// ---------------------------------------------------------------------------

export function freshness(u: University, today = new Date()): { verifiedAt?: string; months: number | null; stale: boolean; deadlinePassed: boolean } {
  let months: number | null = null;
  if (u.verifiedAt) {
    const [y, m] = u.verifiedAt.split('-').map(Number);
    if (y && m) months = (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m);
  }
  const deadline = nextDeadline(u, today);
  return { verifiedAt: u.verifiedAt, months, stale: months !== null && months > 6, deadlinePassed: deadline.passed };
}

// ---------------------------------------------------------------------------
// Preparation plans → tasks
// ---------------------------------------------------------------------------

export interface PlannedTask {
  title: string;
  description?: string;
  category: TaskCategory;
  dueDate: string;
  source: string;
}

const isoPlus = (base: Date, days: number) => new Date(base.getTime() + days * DAY).toISOString().slice(0, 10);

/**
 * Weekly steps from today to the exam date: a diagnostic, the official topic list, topic blocks, a full mock exam
 * in real conditions and a final review. At most eight tasks so the list stays usable.
 */
export function prepPlanTasks(exam: ExamNeed, examDate: string, t: (key: string, vars?: Record<string, string | number>) => string, tx: (text: string) => string, today = new Date()): PlannedTask[] {
  const start = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const end = new Date(`${examDate}T00:00:00Z`);
  const days = Math.max(7, Math.round((end.getTime() - start.getTime()) / DAY));
  const steps = Math.max(3, Math.min(8, Math.floor(days / 7)));
  const name = t(`route.exam.${exam.id}`);
  // Four fixed steps (diagnostic, topics, mock, final review) plus at least one block of topics.
  const blocks = Math.max(1, steps - 4);
  const plan: { title: string; description?: string }[] = [{ title: t('route.prep.m.diagnostic', { exam: name }), description: t('route.prep.m.diagnostic.text') }];
  plan.push({ title: t('route.prep.m.topics', { exam: name }), description: t('route.prep.m.topics.text') });
  for (let i = 0; i < blocks; i++) {
    const milestone = exam.milestones?.[i % (exam.milestones?.length || 1)];
    plan.push({ title: t('route.prep.m.block', { exam: name, n: i + 1, total: blocks }), description: milestone ? tx(milestone) : t('route.prep.m.block.text') });
  }
  plan.push({ title: t('route.prep.m.mock', { exam: name }), description: t('route.prep.m.mock.text') });
  plan.push({ title: t('route.prep.m.final', { exam: name }), description: t('route.prep.m.final.text') });
  // Spread the due dates evenly; the last one is two days before the exam.
  const span = Math.max(plan.length, days - 2);
  return plan.map((item, i) => ({
    ...item,
    category: exam.category,
    dueDate: isoPlus(start, Math.round(((i + 1) / plan.length) * span)),
    source: 'route_prep',
  }));
}
