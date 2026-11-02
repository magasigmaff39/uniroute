// Programme recommender and the graduate calculators (grade → GPA 4.0, national credits → ECTS, TA/RA funding
// balance). Deterministic and explainable: every recommendation carries reason keys the UI translates.
import { PROGRAM_DATABASE, PROGRAM_TYPES } from '../data/programs.js';
import { nextRegistrationDeadline, daysLeft } from './dates.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Destination → the region filter of the profile (Turkey sits with Asia, as in the university base). */
export const COUNTRY_REGION = { uk: 'europe', ie: 'europe', mt: 'europe', de: 'europe', fr: 'europe', es: 'europe', cz: 'europe', us: 'usa_canada', ca: 'usa_canada', kr: 'asia', jp: 'asia', cn: 'asia', tr: 'asia', au: null };

const GRADE_NUMBER = { grade_7: 7, grade_8: 8, grade_9: 9, grade_10: 10, grade_11: 11, grade_12: 12, college: 12, gap_year: 12 };
const FREE_FUNDING = new Set(['full', 'stipend', 'free']);

/** Study goal implied by an older profile that only has a track. */
export function goalOf(profile) {
  if (profile?.studyGoal) return profile.studyGoal;
  if (profile?.targetTrack === 'school') return 'school';
  if (profile?.targetTrack === 'college') return 'college';
  return 'bachelor';
}

/**
 * Rank programmes for an applicant.
 * @returns {{ program: object, fit: number, reasons: { key: string, vars?: object }[], deadline: string | null }[]}
 */
export function recommendPrograms(profile, { goal = goalOf(profile), limit = 12, types = null, programs = PROGRAM_DATABASE, now = new Date() } = {}) {
  const age = Number(profile?.age) || null;
  const grade = GRADE_NUMBER[profile?.grade] || null;
  const majors = new Set(profile?.targetMajors || []);
  const regions = new Set(profile?.targetRegions || []);
  const studied = profile?.languagePlan?.language || null;
  const graduateGoal = goal === 'master' || goal === 'phd' || goal === 'mba';
  const inSchool = String(profile?.grade || '').startsWith('grade_');

  const scored = [];
  for (const p of programs) {
    if (types && !types.includes(p.type)) continue;
    let fit = 30;
    const reasons = [];

    if (PROGRAM_TYPES[p.type]?.goals.includes(goal)) {
      fit += 25;
      reasons.push({ key: 'prog.reason.goal' });
    } else fit -= 15;

    // Age and audience: out-of-range programmes are not recommended at all.
    if (age && p.ages) {
      const [min, max] = p.ages;
      if (age < min - 1 || (max && age > max)) continue;
      reasons.push(max ? { key: 'prog.reason.age', vars: { min, max } } : { key: 'prog.reason.ageFrom', vars: { min } });
      fit += 5;
    }
    if (grade && p.grades?.length) {
      if (p.grades.includes(grade)) {
        fit += 10;
        reasons.push({ key: 'prog.reason.grade', vars: { grade } });
      } else fit -= 10;
    }
    if (p.audience === 'graduate' && !graduateGoal) fit -= 25;
    if (p.audience === 'school' && graduateGoal) fit -= 25;
    // University-student programmes (research internships, Erasmus+, Work and Travel) do not fit someone still at school.
    if (p.audience === 'student' && inSchool) fit -= 35;
    // Programmes open only to some countries or universities: shown, but not on top.
    if (p.restricted) fit -= 8;

    if (p.majors?.some((m) => majors.has(m))) {
      fit += 12;
      reasons.push({ key: 'prog.reason.major' });
    }
    if (p.online) {
      fit += 4;
      reasons.push({ key: 'prog.reason.online' });
    } else if (regions.size && p.countries.some((c) => regions.has(COUNTRY_REGION[c]))) {
      fit += 10;
      reasons.push({ key: 'prog.reason.region' });
    }
    if (profile?.budgetTier === 'grant_only') {
      if (FREE_FUNDING.has(p.funding)) {
        fit += 15;
        reasons.push({ key: 'prog.reason.funded' });
      } else if (p.funding === 'paid') fit -= 15;
    } else if (profile?.budgetTier === 'up_to_5k' && p.funding === 'paid') fit -= 6;
    if (studied && p.language === studied) {
      fit += 8;
      reasons.push({ key: 'prog.reason.language' });
    }

    const deadline = nextRegistrationDeadline(p.deadline, now);
    const left = daysLeft(deadline, now);
    if (left !== null && left >= 0 && left <= 60) {
      fit += 5;
      reasons.push({ key: 'prog.reason.soon', vars: { n: left } });
    }
    scored.push({ program: p, fit: clamp(Math.round(fit), 5, 98), reasons: reasons.slice(0, 4), deadline });
  }
  scored.sort((a, b) => b.fit - a.fit || (a.deadline && b.deadline ? (a.deadline < b.deadline ? -1 : 1) : a.deadline ? -1 : 1));
  return limit ? scored.slice(0, limit) : scored;
}

// ---------------------------------------------------------------------------
// Grades and credits

/** Kazakhstan's university letter scale (point-rating system), percent → GPA 4.0. */
const KZ_100 = [
  [95, 4.0],
  [90, 3.67],
  [85, 3.33],
  [80, 3.0],
  [75, 2.67],
  [70, 2.33],
  [65, 2.0],
  [60, 1.67],
  [55, 1.33],
  [50, 1.0],
];

export const GRADE_SCALES = ['us4', 'kz100', 'kz5', 'de', 'pct'];

/** A grade on a national scale → GPA on the 4.0 scale (estimate; universities use their own conversions). */
export function toGpa4(value, scale) {
  const v = Number(value);
  if (!Number.isFinite(v)) return null;
  switch (scale) {
    case 'us4':
      return clamp(v, 0, 4);
    case 'kz100': {
      const row = KZ_100.find(([min]) => v >= min);
      return row ? row[1] : 0;
    }
    case 'kz5':
      // School/old university 5-point scale: 5 → 4.0, 4 → 3.0, 3 → 2.0.
      return clamp(v - 1, 0, 4);
    case 'de':
      // German 1.0 (best) … 4.0 (pass).
      return clamp(5 - v, 0, 4);
    case 'pct':
      return clamp((v / 100) * 4, 0, 4);
    default:
      return null;
  }
}

/** Credit systems → ECTS factor. Kazakhstan moved to ECTS-compatible credits (1 credit = 30 h) in 2018. */
export const CREDIT_SYSTEMS = { ects: 1, kz_new: 1, kz_old: 1.75, us: 2 };

export function creditsToEcts(credits, system) {
  const n = Number(credits);
  const f = CREDIT_SYSTEMS[system];
  return Number.isFinite(n) && f ? Math.round(n * f * 10) / 10 : 0;
}

/**
 * Prerequisite check: each row is an area the programme requires (in ECTS) and what the applicant has (in their
 * own credits). Returns per-row shortfall and the overall coverage.
 */
export function prerequisiteCoverage(rows) {
  const out = (rows || []).map((r) => {
    const required = Math.max(0, Number(r.requiredEcts) || 0);
    const have = creditsToEcts(r.credits, r.system || 'ects');
    return { ...r, have, required, missing: Math.max(0, Math.round((required - have) * 10) / 10), ok: have >= required };
  });
  const required = out.reduce((n, r) => n + r.required, 0);
  const have = out.reduce((n, r) => n + Math.min(r.have, r.required), 0);
  return { rows: out, percent: required ? Math.round((have / required) * 100) : 0, missingAreas: out.filter((r) => !r.ok).length };
}

/**
 * TA / RA funding: what a year costs and what the assistantship brings in, USD.
 * waiverPct — share of tuition the position waives; stipend — per month; months — paid months a year.
 */
export function fundingBalance({ tuition = 0, waiverPct = 100, stipend = 0, months = 12, living = 0 }) {
  const tuitionPaid = Math.max(0, Math.round(Number(tuition) * (1 - clamp(Number(waiverPct) || 0, 0, 100) / 100)));
  const income = Math.max(0, Math.round(Number(stipend) * clamp(Number(months) || 0, 0, 12)));
  const livingYear = Math.max(0, Math.round(Number(living) * 12));
  const cost = tuitionPaid + livingYear;
  return { tuitionPaid, income, living: livingYear, cost, balance: income - cost, coverage: cost ? Math.round((income / cost) * 100) : 100 };
}
