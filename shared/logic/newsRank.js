// News recommendation: a transparent score per item from the applicant's goal and track, grade, target
// universities, regions, majors, budget, the item's freshness and what the reader told the feed (saved,
// hidden, tag interest). Every point added is returned as a reason key so the UI can say *why*.
import { UNIVERSITY_BY_ID } from '../data/universities/index.js';

const DAY = 86_400_000;
const GRADUATE_GOALS = new Set(['master', 'phd', 'mba']);

/** Which news categories serve a study goal. */
export const GOAL_CATEGORIES = {
  school: ['school'],
  college: ['college'],
  bachelor: ['university'],
  language: ['university', 'language'],
  master: ['graduate', 'university'],
  phd: ['graduate'],
  mba: ['graduate'],
  short: ['university', 'school', 'language'],
};

const MAJOR_HINTS = [
  [/\bit\b|stem|cs\b|программ|информат|ии\b|ai\b|data|fintech|кибер/i, ['cs_ai', 'software_eng', 'data_science']],
  [/бизнес|business|эконом|финанс|need-based/i, ['business_finance', 'economics']],
  [/медиц|биолог|medic|bio/i, ['medicine_bio']],
  [/инженер|engineer|робот|robot/i, ['engineering', 'robotics']],
  [/право|law/i, ['international_law']],
];

function trackOf(goal, profile) {
  if (goal) return goal;
  if (profile?.targetTrack === 'school') return 'school';
  if (profile?.targetTrack === 'college') return 'college';
  return 'bachelor';
}

/** Region of a news item: its own field, else the institution's region. */
export function newsRegion(item) {
  if (item.region) return item.region;
  const u = item.institutionId ? UNIVERSITY_BY_ID.get(item.institutionId) : null;
  return u?.region || null;
}

function newsMajors(item) {
  if (item.majors?.length) return item.majors;
  const text = `${item.title} ${(item.tags || []).join(' ')} ${item.badge || ''}`;
  const out = new Set();
  for (const [re, majors] of MAJOR_HINTS) if (re.test(text)) majors.forEach((m) => out.add(m));
  return [...out];
}

const isGrantNews = (item) => /грант|стипенд|scholar|100%|need-blind|бесплат|free/i.test(`${item.title} ${item.badge || ''} ${(item.tags || []).join(' ')}`);

/**
 * @param {Array} items  educational news items (curated and live)
 * @param {{ profile?: object, goal?: string, prefs?: { saved?: string[], hidden?: string[], tagWeights?: Record<string, number> }, now?: Date }} ctx
 * @returns {{ item: object, score: number, reasons: { key: string, vars?: object }[], archived: boolean, ageDays: number | null }[]}
 */
export function rankNews(items, { profile = null, goal = null, prefs = null, now = new Date() } = {}) {
  const g = trackOf(goal || profile?.studyGoal, profile);
  const categories = GOAL_CATEGORIES[g] || GOAL_CATEGORIES.bachelor;
  const targets = new Set(profile?.targetUniversityIds || []);
  const regions = new Set(profile?.targetRegions || []);
  const majors = new Set(profile?.targetMajors || []);
  const hidden = new Set(prefs?.hidden || []);
  const saved = new Set(prefs?.saved || []);
  const weights = prefs?.tagWeights || {};

  const out = [];
  for (const item of items) {
    if (hidden.has(item.id)) continue;
    let score = 20;
    const reasons = [];

    const itemCats = [item.category, item.targetTrack].filter(Boolean);
    if (itemCats.some((c) => categories.includes(c))) {
      score += 25;
      reasons.push({ key: 'news.reason.track' });
    } else if (item.category && item.category !== 'all') score -= GRADUATE_GOALS.has(g) && item.category === 'school' ? 30 : 15;

    if (profile?.grade && item.targetGrades?.includes(profile.grade)) {
      score += 12;
      reasons.push({ key: 'news.reason.grade' });
    }
    if (item.institutionId && targets.has(item.institutionId)) {
      score += 40;
      reasons.push({ key: 'news.reason.target', vars: { name: UNIVERSITY_BY_ID.get(item.institutionId)?.shortName || item.institutionName } });
    }
    const region = newsRegion(item);
    if (regions.size && region) {
      if (regions.has(region)) {
        score += 15;
        reasons.push({ key: 'news.reason.region' });
      } else score -= 12;
    }
    if (majors.size && newsMajors(item).some((m) => majors.has(m))) {
      score += 10;
      reasons.push({ key: 'news.reason.major' });
    }
    if (profile?.budgetTier === 'grant_only' && isGrantNews(item)) {
      score += 12;
      reasons.push({ key: 'news.reason.grant' });
    }

    const ts = Date.parse(item.date);
    const ageDays = Number.isFinite(ts) ? Math.floor((now.getTime() - ts) / DAY) : null;
    const archived = ageDays !== null && ageDays > 180;
    if (ageDays !== null) {
      if (ageDays <= 14) {
        score += 14;
        reasons.push({ key: 'news.reason.fresh' });
      } else if (ageDays <= 45) score += 6;
      else if (archived) score -= 18;
    }

    const interest = (item.tags || []).reduce((n, tag) => n + (weights[tag] || 0), 0);
    if (interest) {
      score += Math.max(-20, Math.min(20, interest * 4));
      if (interest > 0) reasons.push({ key: 'news.reason.interest' });
    }
    if (saved.has(item.id)) score += 5;

    out.push({ item, score: Math.round(score), reasons: reasons.slice(0, 3), archived, ageDays });
  }
  out.sort((a, b) => b.score - a.score || String(b.item.date).localeCompare(String(a.item.date)));
  return out;
}

/** Search queries for the live feed (Google News) built from the profile. */
export function liveNewsQueries({ goal, regions = [], targets = [], lang = 'ru' }) {
  const ru = lang !== 'en';
  const byGoal = {
    school: ru ? 'НИШ РФМШ БИЛ поступление грант' : 'boarding school scholarship international students',
    college: ru ? 'колледж грант ТиПО Казахстан' : 'community college international students transfer',
    bachelor: ru ? 'поступление в университет грант 2027' : 'university admissions international students 2027',
    language: ru ? 'языковая школа за рубежом учёба виза' : 'language school study abroad student visa',
    master: ru ? 'магистратура стипендия 2027 Болашак' : 'master scholarship 2027 international students',
    phd: ru ? 'PhD финансирование докторантура стипендия' : 'funded PhD positions international students',
    mba: ru ? 'MBA стипендия бизнес-школа' : 'MBA scholarship international applicants',
    short: ru ? 'летняя школа стипендия школьники студенты' : 'summer school scholarship students 2027',
  };
  const regionWords = {
    kazakhstan: ru ? 'Казахстан' : 'Kazakhstan',
    europe: ru ? 'Европа' : 'Europe',
    usa_canada: ru ? 'США Канада' : 'USA Canada',
    asia: ru ? 'Корея Япония Китай' : 'Korea Japan Singapore',
  };
  const queries = [{ q: byGoal[goal] || byGoal.bachelor, label: goal || 'bachelor' }];
  for (const r of regions.slice(0, 2)) if (regionWords[r]) queries.push({ q: `${regionWords[r]} ${ru ? 'студенты поступление' : 'international students admissions'}`, label: r });
  for (const id of targets.slice(0, 2)) {
    const u = UNIVERSITY_BY_ID.get(id);
    if (u) queries.push({ q: `"${u.name}"`, label: u.shortName || u.name, institutionId: u.id });
  }
  return queries.slice(0, 5);
}
