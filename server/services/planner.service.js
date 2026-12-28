// Admission planner state that belongs to the applicant but not to the profile itself: favourite olympiads,
// deadlines marked as done, the applicant's own dates and the motivation-letter draft. Stored as one JSON
// document per user (like the profile), so it follows the applicant across devices.
import { getStore, nowIso } from '../db/store.js';
import { badRequest } from '../utils/errors.js';
import { OLYMPIAD_BY_ID } from '../../shared/data/olympiads.js';
import { PROGRAM_BY_ID } from '../../shared/data/programs.js';
import { GRADUATE_SCHOLARSHIPS, WRITING_TEMPLATES } from '../../shared/data/graduate.js';

const MAX_BYTES = 300_000;
const OUTREACH_STATUSES = ['draft', 'sent', 'read', 'interview', 'agreed', 'declined'];
const WRITING_KINDS = Object.keys(WRITING_TEMPLATES);
/** Graduate scholarships can be followed like programmes (their dates go to «Дедлайны»). */
const SCHOLARSHIP_IDS = new Set(GRADUATE_SCHOLARSHIPS.map((s) => s.id));
const DEADLINE_KINDS = ['application', 'documents', 'scholarship', 'exam', 'olympiad', 'other'];

const str = (v, max) => String(v ?? '').slice(0, max);
const isoDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

// «Мой путь»: the route decisions, applications, answers of the admissions offices and notes.
const ROUTE_STEPS = ['specialized_school', 'stay_school', 'college', 'university', 'university_short', 'foundation', 'work_then_study', 'master', 'phd', 'mba'];
const ROUTE_DECISIONS = ['step', 'where', 'funding', 'major', 'primary'];
const APPLICATION_STATUSES = ['planning', 'preparing', 'submitted', 'verified', 'exam', 'waiting', 'accepted', 'waitlist', 'rejected', 'enrolled'];
const CHANNELS = ['online', 'in_person', 'email', 'post', 'unknown'];
const ANSWER_SOURCES = ['phone', 'visit', 'website', 'instagram', 'email', 'chat', 'other'];
const ids = (v, max, cap) => (Array.isArray(v) ? [...new Set(v.map((x) => str(x, max)).filter(Boolean))].slice(0, cap) : []);

const ROUTE_STAGES = ['decide', 'exams', 'list', 'documents', 'apply', 'results', 'after'];
const STEP_SOURCES = ['own', 'auto', 'book'];

function sanitizeRoute(input) {
  const r = input && typeof input === 'object' ? input : {};
  const applications = {};
  for (const [id, a] of Object.entries(r.applications && typeof r.applications === 'object' ? r.applications : {}).slice(0, 60)) {
    if (!a || typeof a !== 'object') continue;
    applications[str(id, 80)] = {
      status: APPLICATION_STATUSES.includes(a.status) ? a.status : 'planning',
      channel: CHANNELS.includes(a.channel) ? a.channel : 'unknown',
      nextDate: isoDate(a.nextDate),
      nextLabel: str(a.nextLabel, 120),
      note: str(a.note, 2000),
      updatedAt: str(a.updatedAt, 40) || nowIso(),
    };
  }
  const answers = (Array.isArray(r.answers) ? r.answers : []).slice(0, 300).flatMap((a) => {
    const answer = str(a?.answer, 1000).trim();
    const topic = str(a?.topic, 160).trim();
    if (!answer || !topic) return [];
    return [
      {
        id: str(a.id, 60) || `ans_${Math.random().toString(36).slice(2, 10)}`,
        universityId: a.universityId ? str(a.universityId, 80) : null,
        topic,
        answer,
        source: ANSWER_SOURCES.includes(a.source) ? a.source : 'other',
        who: str(a.who, 120),
        date: isoDate(a.date) || nowIso().slice(0, 10),
        written: Boolean(a.written),
        createdAt: str(a.createdAt, 40) || nowIso(),
      },
    ];
  });
  const history = (Array.isArray(r.history) ? r.history : []).slice(0, 100).flatMap((h) =>
    ROUTE_DECISIONS.includes(h?.decision) ? [{ id: str(h.id, 60) || `rc_${Math.random().toString(36).slice(2, 10)}`, decision: h.decision, from: str(h.from, 400), to: str(h.to, 400), at: str(h.at, 40) || nowIso() }] : [],
  );
  const notes = {};
  for (const [k, v] of Object.entries(r.notes && typeof r.notes === 'object' ? r.notes : {}).slice(0, 60)) if (typeof v === 'string' && v.trim()) notes[str(k, 80)] = str(v, 5000);
  const practice = {};
  for (const [k, list] of Object.entries(r.practice && typeof r.practice === 'object' ? r.practice : {}).slice(0, 40)) {
    const attempts = (Array.isArray(list) ? list : []).slice(0, 30).flatMap((a) => (isoDate(a?.date) ? [{ date: isoDate(a.date), ...(a.score ? { score: str(a.score, 40) } : {}) }] : []));
    if (attempts.length) practice[str(k, 60)] = attempts;
  }
  const customSteps = (Array.isArray(r.customSteps) ? r.customSteps : []).slice(0, 120).flatMap((x) => {
    const title = str(x?.title, 200).trim();
    if (!title) return [];
    return [
      {
        id: str(x.id, 60) || `cs_${Math.random().toString(36).slice(2, 10)}`,
        stage: ROUTE_STAGES.includes(x.stage) ? x.stage : 'decide',
        title,
        ...(isoDate(x.date) ? { date: isoDate(x.date) } : {}),
        done: Boolean(x.done),
        source: STEP_SOURCES.includes(x.source) ? x.source : 'own',
        ...(x.ref ? { ref: str(x.ref, 80) } : {}),
      },
    ];
  });
  return {
    step: ROUTE_STEPS.includes(r.step) ? r.step : undefined,
    countries: ids(r.countries, 60, 30),
    primaryId: r.primaryId ? str(r.primaryId, 80) : null,
    backupIds: ids(r.backupIds, 80, 10),
    applications,
    answers,
    history,
    notes,
    practice,
    customSteps,
  };
}

/** Keeps only the known shape so the document cannot grow with arbitrary data. */
function sanitize(input = {}) {
  const favorites = Array.isArray(input.favoriteOlympiadIds) ? [...new Set(input.favoriteOlympiadIds.map((x) => str(x, 80)).filter((id) => OLYMPIAD_BY_ID.has(id)))].slice(0, 100) : [];
  const done = {};
  for (const [k, v] of Object.entries(input.deadlineDone && typeof input.deadlineDone === 'object' ? input.deadlineDone : {}).slice(0, 500)) {
    if (v) done[str(k, 120)] = isoDate(String(v).slice(0, 10)) || nowIso().slice(0, 10);
  }
  const custom = (Array.isArray(input.customDeadlines) ? input.customDeadlines : []).slice(0, 200).flatMap((d) => {
    const date = isoDate(d?.date);
    const title = str(d?.title, 160).trim();
    if (!date || !title) return [];
    return [{ id: str(d.id, 60) || `cd_${Math.random().toString(36).slice(2, 10)}`, title, date, kind: DEADLINE_KINDS.includes(d.kind) ? d.kind : 'other', universityId: d.universityId ? str(d.universityId, 80) : null, note: d.note ? str(d.note, 500) : '' }];
  });
  const essay = input.essay && typeof input.essay === 'object' ? input.essay : null;

  const favoriteProgramIds = Array.isArray(input.favoriteProgramIds)
    ? [...new Set(input.favoriteProgramIds.map((x) => str(x, 80)).filter((id) => PROGRAM_BY_ID.has(id) || SCHOLARSHIP_IDS.has(id)))].slice(0, 100)
    : [];
  const outreach = (Array.isArray(input.outreach) ? input.outreach : []).slice(0, 100).flatMap((c) => {
    const name = str(c?.name, 120).trim();
    if (!name) return [];
    return [
      {
        id: str(c.id, 60) || `or_${Math.random().toString(36).slice(2, 10)}`,
        name,
        university: str(c.university, 160),
        lab: str(c.lab, 160),
        email: str(c.email, 160),
        topic: str(c.topic, 200),
        status: OUTREACH_STATUSES.includes(c.status) ? c.status : 'draft',
        sentAt: isoDate(c.sentAt),
        followUpAt: isoDate(c.followUpAt),
        note: str(c.note, 1000),
        updatedAt: str(c.updatedAt, 40) || nowIso(),
      },
    ];
  });
  const prefs = input.newsPrefs && typeof input.newsPrefs === 'object' ? input.newsPrefs : {};
  const tagWeights = {};
  for (const [k, v] of Object.entries(prefs.tagWeights && typeof prefs.tagWeights === 'object' ? prefs.tagWeights : {}).slice(0, 200)) {
    const n = Number(v);
    if (Number.isFinite(n) && n) tagWeights[str(k, 60)] = Math.max(-10, Math.min(10, Math.round(n)));
  }
  const newsPrefs = {
    saved: Array.isArray(prefs.saved) ? [...new Set(prefs.saved.map((x) => str(x, 80)))].slice(0, 200) : [],
    hidden: Array.isArray(prefs.hidden) ? [...new Set(prefs.hidden.map((x) => str(x, 80)))].slice(0, 500) : [],
    tagWeights,
  };
  const learningAgreement = (Array.isArray(input.learningAgreement) ? input.learningAgreement : []).slice(0, 60).map((r) => ({
    id: str(r?.id, 60) || `la_${Math.random().toString(36).slice(2, 10)}`,
    homeCourse: str(r?.homeCourse, 160),
    homeCredits: Math.max(0, Math.min(60, Number(r?.homeCredits) || 0)),
    hostCourse: str(r?.hostCourse, 160),
    hostEcts: Math.max(0, Math.min(60, Number(r?.hostEcts) || 0)),
  }));
  const drafts = {};
  for (const kind of WRITING_KINDS) if (typeof input.drafts?.[kind] === 'string' && input.drafts[kind].trim()) drafts[kind] = str(input.drafts[kind], 20_000);
  const lp = input.languagePlan && typeof input.languagePlan === 'object' ? input.languagePlan : null;
  const languagePlan = lp
    ? {
        language: str(lp.language, 8) || 'en',
        level: str(lp.level, 4),
        exam: lp.exam ? str(lp.exam, 20) : undefined,
        target: Number.isFinite(Number(lp.target)) ? Number(lp.target) : undefined,
        hoursPerWeek: Number.isFinite(Number(lp.hoursPerWeek)) ? Math.max(1, Math.min(40, Number(lp.hoursPerWeek))) : undefined,
        testedAt: lp.testedAt ? str(lp.testedAt, 40) : undefined,
        testScore: Number.isFinite(Number(lp.testScore)) ? Number(lp.testScore) : undefined,
      }
    : null;

  return { favoriteOlympiadIds: favorites, deadlineDone: done, customDeadlines: custom, essay, favoriteProgramIds, outreach, newsPrefs, learningAgreement, drafts, languagePlan, route: sanitizeRoute(input.route) };
}

export async function getPlanner(userId) {
  const store = await getStore();
  const row = await store.get('planners', userId);
  return row ? { planner: row.planner, updatedAt: row.updatedAt } : { planner: null, updatedAt: null };
}

export async function savePlanner(userId, input) {
  const planner = sanitize(input);
  if (JSON.stringify(planner).length > MAX_BYTES) throw badRequest('Данные планировщика слишком большие', 'PLANNER_TOO_LARGE');
  const store = await getStore();
  const row = await store.set('planners', userId, { userId, planner, updatedAt: nowIso() });
  return { planner: row.planner, updatedAt: row.updatedAt };
}
