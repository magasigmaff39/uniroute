// Language calculators shared by the client and the server: CEFR ↔ exam scores, how many weeks of study a
// target needs, the all-inclusive budget of a language course abroad, and the placement-test scoring.
// Everything here is a transparent estimate — the UI shows the inputs and labels the result as such.
import { CEFR_LEVELS, CEFR_HOURS, LANGUAGE_BY_ID, EXAM_BY_ID, DESTINATION_BY_ID } from '../data/languages.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const HOUR_KEYS = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** CEFR level → index on the 0–6 scale (A0 = 0, C2 = 6); unknown → 0. */
export function cefrIndex(level) {
  const i = CEFR_LEVELS.indexOf(String(level || '').toUpperCase());
  return i < 0 ? 0 : i + 1;
}

/** Index → the CEFR level that index has fully reached (4.6 → B2). */
export function cefrFromIndex(index) {
  if (index < 1) return 'A0';
  return CEFR_LEVELS[clamp(Math.floor(index + 1e-9), 1, 6) - 1];
}

/** Cumulative guided learning hours at a (fractional) index, linear inside a level; above C2 +350 h per step. */
export function hoursAt(index) {
  const i = clamp(Number(index) || 0, 0, 7);
  if (i >= 6) return CEFR_HOURS.C2 + (i - 6) * 350;
  const lo = Math.floor(i);
  const frac = i - lo;
  const a = CEFR_HOURS[HOUR_KEYS[lo]];
  const b = CEFR_HOURS[HOUR_KEYS[lo + 1]];
  return a + (b - a) * frac;
}

function interpolate(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

/** Exam result → CEFR index. Band exams take a number, level exams the certificate name ("TDN 4"). */
export function examToIndex(examId, score) {
  const exam = EXAM_BY_ID.get(examId);
  if (!exam) return null;
  if (exam.scale === 'band') {
    const n = Number(score);
    return Number.isFinite(n) ? interpolate(exam.points, n) : null;
  }
  return exam.levels?.[score] ?? null;
}

const BAND_STEP = { ielts: 0.5, toefl: 1, duolingo: 5 };

/** The lowest exam result that corresponds to a CEFR index (band exams are rounded up to the exam's step). */
export function indexToExamScore(examId, index) {
  const exam = EXAM_BY_ID.get(examId);
  if (!exam) return null;
  if (exam.scale === 'band') {
    const inverse = exam.points.map(([s, i]) => [i, s]);
    const raw = interpolate(inverse, index);
    const step = BAND_STEP[examId] || 1;
    return Math.ceil(raw / step - 1e-9) * step;
  }
  const entries = Object.entries(exam.levels || {}).sort((a, b) => a[1] - b[1]);
  const hit = entries.find(([, i]) => i >= index - 1e-9);
  return hit ? hit[0] : entries[entries.length - 1]?.[0] ?? null;
}

/**
 * How long it takes to get from the current level to a target.
 * @param {{ language?: string, fromLevel: string, toIndex?: number, exam?: string, target?: number|string, hoursPerWeek?: number }} p
 */
export function studyPlan({ language = 'en', fromLevel, toIndex, exam, target, hoursPerWeek = 20 }) {
  const lang = LANGUAGE_BY_ID.get(language) || LANGUAGE_BY_ID.get('en');
  const from = cefrIndex(fromLevel);
  const to = toIndex ?? (exam ? examToIndex(exam, target) : null) ?? from;
  const factor = lang.factor;
  const hours = Math.max(0, Math.round((hoursAt(to) - hoursAt(from)) * factor));
  const perWeek = clamp(Number(hoursPerWeek) || 20, 2, 40);
  const weeks = hours ? Math.ceil(hours / perWeek) : 0;
  return {
    language: lang.id,
    fromIndex: from,
    toIndex: Math.round(to * 100) / 100,
    fromLevel: cefrFromIndex(from),
    // IELTS 6.5 sits two thirds into B2: shown as «B2+», not rounded up to C1.
    targetLevel: `${cefrFromIndex(to)}${to % 1 >= 0.5 ? '+' : ''}`,
    factor,
    hours,
    hoursPerWeek: perWeek,
    weeks,
    months: Math.round((weeks / 4.33) * 10) / 10,
    reached: to <= from,
  };
}

/**
 * All-inclusive budget of a language course abroad, USD. Housing falls back to the cheapest available type
 * when the chosen one is not offered in that country (the result says which one was used).
 */
export function packageBudget({ destinationId, weeks = 4, intensity = 20, housing = 'homestay', withFlight = true }) {
  const d = DESTINATION_BY_ID.get(destinationId);
  if (!d) return null;
  const w = clamp(Math.round(Number(weeks) || 1), 1, 104);
  const coursePerWeek = intensity >= 30 && d.course30 ? d.course30 : d.course20;
  const options = ['homestay', 'residence', 'apartment'].filter((h) => d[h]);
  const usedHousing = d[housing] ? housing : options.sort((a, b) => d[a] - d[b])[0];
  const housingPerWeek = d[usedHousing] || 0;
  const course = coursePerWeek * w;
  const living = housingPerWeek * w;
  const insurance = d.insuranceWeek * w;
  const flight = withFlight ? d.flight : 0;
  const total = course + living + d.registration + insurance + d.visa + flight;
  return {
    destination: d,
    weeks: w,
    intensity: intensity >= 30 && d.course30 ? 30 : 20,
    housing: usedHousing,
    housingFallback: usedHousing !== housing,
    lines: { course, housing: living, registration: d.registration, insurance, visa: d.visa, flight },
    total,
    perWeek: Math.round((course + living + insurance) / w),
  };
}

/**
 * Placement test scoring. `answers` maps question id → chosen option index; `questions` carry `level` and
 * `answer`. A level counts as reached when at least 3 of its 4 questions are right and every lower level had
 * at least 2 — robust to a lucky guess at the top.
 */
export function scorePlacement(questions, answers) {
  const perLevel = Object.fromEntries(CEFR_LEVELS.map((l) => [l, { right: 0, total: 0 }]));
  for (const q of questions) {
    const bucket = perLevel[q.level];
    if (!bucket) continue;
    bucket.total += 1;
    if (answers[q.id] === q.answer) bucket.right += 1;
  }
  let level = 'A0';
  for (const l of CEFR_LEVELS) {
    const { right, total } = perLevel[l];
    if (!total) continue;
    const need = Math.ceil(total * 0.75);
    if (right >= need) level = l;
    else if (right < Math.ceil(total / 2)) break;
  }
  const right = Object.values(perLevel).reduce((n, b) => n + b.right, 0);
  return { level, right, total: questions.length, perLevel };
}
