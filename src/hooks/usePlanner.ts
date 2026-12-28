import { useCallback, useEffect, useRef, useState } from 'react';
import type { CustomDeadline, EssayDraft, LanguagePlan, LearningAgreementRow, NewsPrefs, OutreachContact, PlannerState, RouteState, WritingKind } from '../types';
import { plannerApi } from '../lib/api';
import { OLYMPIAD_BY_ID } from '../../shared/data/olympiads.js';
import { PROGRAM_BY_ID } from '../../shared/data/programs.js';
import { GRADUATE_SCHOLARSHIPS } from '../../shared/data/graduate.js';

const EMPTY_PREFS: NewsPrefs = { saved: [], hidden: [], tagWeights: {} };
const EMPTY: PlannerState = { favoriteOlympiadIds: [], deadlineDone: {}, customDeadlines: [], essay: null, favoriteProgramIds: [], outreach: [], newsPrefs: EMPTY_PREFS, learningAgreement: [], drafts: {}, languagePlan: null, route: {} };
const storageKey = (userId: string) => `admitroute_planner_${userId}`;
const SCHOLARSHIP_IDS = new Set(GRADUATE_SCHOLARSHIPS.map((s) => s.id));
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const prefsOf = (p: PlannerState): NewsPrefs => p.newsPrefs || EMPTY_PREFS;
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const objectOr = <T,>(v: unknown, fallback: T): T => (v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : fallback);

/** «Мой путь» as stored: anything missing or malformed becomes empty, so the page never breaks on old data. */
function normalizeRoute(input: unknown): RouteState {
  const r = objectOr<Partial<RouteState>>(input, {});
  return {
    step: typeof r.step === 'string' ? r.step : undefined,
    countries: strings(r.countries),
    primaryId: typeof r.primaryId === 'string' ? r.primaryId : null,
    backupIds: strings(r.backupIds),
    applications: objectOr(r.applications, {}),
    answers: Array.isArray(r.answers) ? r.answers.filter((a) => a && typeof a === 'object' && typeof a.answer === 'string') : [],
    history: Array.isArray(r.history) ? r.history.filter((h) => h && typeof h === 'object' && typeof h.decision === 'string') : [],
    notes: objectOr(r.notes, {}),
    practice: objectOr(r.practice, {}),
    customSteps: Array.isArray(r.customSteps) ? r.customSteps.filter((x) => x && typeof x === 'object' && typeof x.title === 'string' && typeof x.id === 'string') : [],
  };
}

/** Interest in a tag moves by `delta` per signal, within ±10. */
function shiftTags(weights: Record<string, number>, tags: string[], delta: number) {
  const next = { ...weights };
  for (const tag of tags) next[tag] = Math.max(-10, Math.min(10, (next[tag] || 0) + delta));
  return next;
}

function normalize(p: Partial<PlannerState> | null | undefined): PlannerState {
  const prefs = p?.newsPrefs && typeof p.newsPrefs === 'object' ? p.newsPrefs : EMPTY_PREFS;
  return {
    // Olympiads and programmes that left the catalogue are dropped so counters never include them.
    favoriteOlympiadIds: Array.isArray(p?.favoriteOlympiadIds) ? p!.favoriteOlympiadIds.filter((id) => OLYMPIAD_BY_ID.has(id)) : [],
    deadlineDone: p?.deadlineDone && typeof p.deadlineDone === 'object' ? p.deadlineDone : {},
    customDeadlines: Array.isArray(p?.customDeadlines) ? p!.customDeadlines : [],
    essay: p?.essay && typeof p.essay === 'object' ? p.essay : null,
    favoriteProgramIds: Array.isArray(p?.favoriteProgramIds) ? p!.favoriteProgramIds.filter((id) => PROGRAM_BY_ID.has(id) || SCHOLARSHIP_IDS.has(id)) : [],
    outreach: Array.isArray(p?.outreach) ? p!.outreach : [],
    newsPrefs: { saved: Array.isArray(prefs.saved) ? prefs.saved : [], hidden: Array.isArray(prefs.hidden) ? prefs.hidden : [], tagWeights: prefs.tagWeights && typeof prefs.tagWeights === 'object' ? prefs.tagWeights : {} },
    learningAgreement: Array.isArray(p?.learningAgreement) ? p!.learningAgreement : [],
    drafts: p?.drafts && typeof p.drafts === 'object' ? p.drafts : {},
    languagePlan: p?.languagePlan && typeof p.languagePlan === 'object' ? p.languagePlan : null,
    route: normalizeRoute(p?.route),
  };
}

function readLocal(userId: string): { planner: PlannerState; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { planner: normalize(parsed.planner), savedAt: Number(parsed.savedAt) || 0 };
  } catch {
    return null;
  }
}

export interface Planner {
  planner: PlannerState;
  toggleFavorite: (olympiadId: string) => void;
  setDeadlineDone: (deadlineId: string, done: boolean) => void;
  addCustomDeadline: (deadline: Omit<CustomDeadline, 'id'>) => void;
  removeCustomDeadline: (id: string) => void;
  saveEssay: (draft: EssayDraft) => void;
  /** Courses, programmes and scholarships the applicant follows. */
  toggleProgram: (id: string) => void;
  saveOutreach: (contact: Omit<OutreachContact, 'id' | 'updatedAt'> & { id?: string }) => void;
  removeOutreach: (id: string) => void;
  /** News feed: save / hide an item and teach the feed which tags interest the reader. */
  saveNews: (id: string) => void;
  hideNews: (id: string, tags: string[]) => void;
  likeTags: (tags: string[], delta: number) => void;
  setLearningAgreement: (rows: LearningAgreementRow[]) => void;
  saveDraft: (kind: WritingKind, text: string) => void;
  setLanguagePlan: (plan: LanguagePlan | null) => void;
  /** «Мой путь»: decisions, applications, answers of the admissions offices, notes. */
  updateRoute: (fn: (route: RouteState) => RouteState) => void;
}

/**
 * The applicant's planner (favourite olympiads, deadline statuses, own dates, essay draft): cached per account
 * in localStorage so it renders instantly, and synced to the server so it follows the applicant across devices.
 */
export function usePlanner(userId: string | undefined): Planner {
  const [planner, setPlanner] = useState<PlannerState>(() => (userId && readLocal(userId)?.planner) || EMPTY);
  // Only local edits are written back; a planner that just arrived from the server is not re-sent.
  const dirty = useRef(false);

  useEffect(() => {
    dirty.current = false;
    if (!userId) {
      setPlanner(EMPTY);
      return;
    }
    const local = readLocal(userId);
    setPlanner(local?.planner || EMPTY);
    let cancelled = false;
    plannerApi
      .get()
      .then((res) => {
        if (cancelled || !res.planner || dirty.current) return;
        if (!local || Date.parse(res.updatedAt || '') > local.savedAt) setPlanner(normalize(res.planner));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !dirty.current) return;
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify({ planner, savedAt: Date.now() }));
    } catch {
      /* quota or private mode — the server copy still works */
    }
    const timer = window.setTimeout(() => {
      plannerApi.save(planner).catch(() => undefined);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [planner, userId]);

  const update = useCallback((fn: (p: PlannerState) => PlannerState) => {
    dirty.current = true;
    setPlanner(fn);
  }, []);

  const toggleFavorite = useCallback(
    (olympiadId: string) =>
      update((p) => ({
        ...p,
        favoriteOlympiadIds: p.favoriteOlympiadIds.includes(olympiadId) ? p.favoriteOlympiadIds.filter((x) => x !== olympiadId) : [...p.favoriteOlympiadIds, olympiadId],
      })),
    [update],
  );

  const setDeadlineDone = useCallback(
    (deadlineId: string, done: boolean) =>
      update((p) => {
        const next = { ...p.deadlineDone };
        if (done) next[deadlineId] = new Date().toISOString().slice(0, 10);
        else delete next[deadlineId];
        return { ...p, deadlineDone: next };
      }),
    [update],
  );

  const addCustomDeadline = useCallback(
    (deadline: Omit<CustomDeadline, 'id'>) =>
      update((p) => ({ ...p, customDeadlines: [...p.customDeadlines, { ...deadline, id: `cd_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }] })),
    [update],
  );

  const removeCustomDeadline = useCallback(
    (id: string) =>
      update((p) => {
        const deadlineDone = { ...p.deadlineDone };
        delete deadlineDone[`custom:${id}`];
        return { ...p, customDeadlines: p.customDeadlines.filter((d) => d.id !== id), deadlineDone };
      }),
    [update],
  );

  const saveEssay = useCallback((draft: EssayDraft) => update((p) => ({ ...p, essay: { ...draft, updatedAt: new Date().toISOString() } })), [update]);

  const toggleProgram = useCallback(
    (id: string) =>
      update((p) => {
        const list = p.favoriteProgramIds || [];
        return { ...p, favoriteProgramIds: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
      }),
    [update],
  );

  const saveOutreach = useCallback(
    (contact: Omit<OutreachContact, 'id' | 'updatedAt'> & { id?: string }) =>
      update((p) => {
        const list = p.outreach || [];
        const next: OutreachContact = { ...contact, id: contact.id || uid('or'), updatedAt: new Date().toISOString() };
        return { ...p, outreach: list.some((c) => c.id === next.id) ? list.map((c) => (c.id === next.id ? next : c)) : [next, ...list] };
      }),
    [update],
  );

  const removeOutreach = useCallback((id: string) => update((p) => ({ ...p, outreach: (p.outreach || []).filter((c) => c.id !== id) })), [update]);

  const saveNews = useCallback(
    (id: string) =>
      update((p) => {
        const prefs = prefsOf(p);
        return { ...p, newsPrefs: { ...prefs, saved: prefs.saved.includes(id) ? prefs.saved.filter((x) => x !== id) : [id, ...prefs.saved] } };
      }),
    [update],
  );

  const hideNews = useCallback(
    (id: string, tags: string[]) =>
      update((p) => {
        const prefs = prefsOf(p);
        return { ...p, newsPrefs: { saved: prefs.saved.filter((x) => x !== id), hidden: [id, ...prefs.hidden].slice(0, 500), tagWeights: shiftTags(prefs.tagWeights, tags, -1) } };
      }),
    [update],
  );

  const likeTags = useCallback(
    (tags: string[], delta: number) =>
      update((p) => {
        const prefs = prefsOf(p);
        return { ...p, newsPrefs: { ...prefs, tagWeights: shiftTags(prefs.tagWeights, tags, delta) } };
      }),
    [update],
  );

  const setLearningAgreement = useCallback((rows: LearningAgreementRow[]) => update((p) => ({ ...p, learningAgreement: rows })), [update]);
  const saveDraft = useCallback((kind: WritingKind, text: string) => update((p) => ({ ...p, drafts: { ...(p.drafts || {}), [kind]: text } })), [update]);
  const setLanguagePlan = useCallback((plan: LanguagePlan | null) => update((p) => ({ ...p, languagePlan: plan })), [update]);
  const updateRoute = useCallback((fn: (route: RouteState) => RouteState) => update((p) => ({ ...p, route: fn(p.route || {}) })), [update]);

  return { planner, toggleFavorite, setDeadlineDone, addCustomDeadline, removeCustomDeadline, saveEssay, toggleProgram, saveOutreach, removeOutreach, saveNews, hideNews, likeTags, setLearningAgreement, saveDraft, setLanguagePlan, updateRoute };
}
