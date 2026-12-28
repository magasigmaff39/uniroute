// «Тест по предметам»: a diagnostic built from the subjects the student chose. The server picks the questions
// (adapting the difficulty of every topic to the student's previous results), shuffles the options, keeps the
// answers to itself and scores the submission. Every attempt is saved; the result shows each subject and topic,
// the weak and strong topics, the change since the previous attempt and what to study next.
import crypto from 'node:crypto';
import { getStore, nowIso } from '../db/store.js';
import { badRequest, notFound } from '../utils/errors.js';
import { SUBJECTS } from '../../shared/data/subjectCatalog.js';
import { QUESTION_BANK, QUESTION_BY_ID } from '../../shared/data/questionBank.js';

const SESSION_TTL_MS = 3 * 3_600_000;
const LANGS = ['ru', 'kk', 'en'];
export const STRONG = 80;
export const WEAK = 60;

const text = (t, lang) => (typeof t === 'string' ? t : t?.[lang] || t?.ru || '');
const percent = (correct, total) => (total ? Math.round((correct / total) * 100) : 0);

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function previousResults(userId, limit = 10) {
  const store = await getStore();
  return store.find('test_results', { where: [['userId', '==', userId]], orderBy: [['at', 'desc']], limit, indexed: true });
}

/** Accuracy of every topic over the previous attempts, the most recent attempt counting most. */
function topicHistory(results) {
  const acc = new Map();
  results.forEach((r, age) => {
    const weight = 1 / (age + 1);
    for (const t of r.perTopic || []) {
      const key = `${t.subject}.${t.topic}`;
      const cur = acc.get(key) || { correct: 0, total: 0, attempts: 0, lastPercent: null };
      cur.correct += t.correct * weight;
      cur.total += t.total * weight;
      cur.attempts += 1;
      if (cur.lastPercent === null) cur.lastPercent = t.percent;
      acc.set(key, cur);
    }
  });
  return acc;
}

/**
 * Questions of one topic. New topic: a basic and a standard one. Weak topic (< 60%): all levels, to see where it
 * breaks. Strong (≥ 80%): the standard and the advanced. In between: standard plus a neighbour. Questions the
 * student saw last time go to the back of the queue, so a retake differs where the bank allows.
 */
function pickTopic(pool, past, seenLast) {
  const byLevel = (d) => shuffle(pool.filter((q) => q.difficulty === d)).sort((a, b) => Number(seenLast.has(a.id)) - Number(seenLast.has(b.id)));
  const accuracy = past && past.total ? (past.correct / past.total) * 100 : null;
  let levels;
  if (accuracy === null) levels = [1, 2];
  else if (accuracy < WEAK) levels = [1, 2, 3];
  else if (accuracy >= STRONG) levels = [2, 3];
  else levels = [2, crypto.randomInt(2) ? 3 : 1];
  const out = [];
  for (const d of levels) {
    const q = byLevel(d).find((x) => !out.includes(x));
    if (q) out.push(q);
  }
  return out;
}

/** Starts a test on 1–3 subjects of the bank. Returns the questions without answers, options shuffled. */
export async function startTest(userId, { subjects, lang }) {
  const chosen = [...new Set((Array.isArray(subjects) ? subjects : []).map(String))].filter((s) => SUBJECTS[s]);
  if (!chosen.length) throw badRequest('Выберите хотя бы один предмет из списка', 'TEST_NO_SUBJECTS');
  if (chosen.length > 3) throw badRequest('Не больше трёх предметов за один тест', 'TEST_TOO_MANY_SUBJECTS');
  const language = LANGS.includes(lang) ? lang : 'ru';
  const past = await previousResults(userId);
  const history = topicHistory(past);
  const seenLast = new Set((past[0]?.items || []).map((i) => i.qid));

  const picked = [];
  for (const subject of chosen) {
    for (const topic of Object.keys(SUBJECTS[subject].topics)) {
      const pool = QUESTION_BANK.filter((q) => q.subject === subject && q.topic === topic);
      picked.push(...pickTopic(pool, history.get(`${subject}.${topic}`), seenLast));
    }
  }
  // Mix topics within a subject, keep the subjects in the chosen order.
  const ordered = chosen.flatMap((s) => shuffle(picked.filter((q) => q.subject === s)));
  const items = ordered.map((q) => ({ qid: q.id, order: shuffle(q.options.map((_, i) => i)) }));

  const store = await getStore();
  const id = `ts_${crypto.randomUUID()}`;
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await store.set('test_sessions', id, { userId, subjects: chosen, lang: language, items, createdAt, expiresAt });

  return {
    sessionId: id,
    expiresAt,
    subjects: chosen,
    questions: items.map(({ qid, order }) => {
      const q = QUESTION_BY_ID.get(qid);
      return { id: qid, subject: q.subject, topic: q.topic, difficulty: q.difficulty, text: text(q.text, language), options: order.map((i) => text(q.options[i], language)) };
    }),
  };
}

function summarize(items) {
  const perSubject = new Map();
  const perTopic = new Map();
  for (const it of items) {
    const s = perSubject.get(it.subject) || { subject: it.subject, correct: 0, total: 0, weighted: 0, weightTotal: 0 };
    s.total += 1;
    s.weightTotal += it.difficulty;
    if (it.correct) {
      s.correct += 1;
      s.weighted += it.difficulty;
    }
    perSubject.set(it.subject, s);
    const key = `${it.subject}.${it.topic}`;
    const t = perTopic.get(key) || { subject: it.subject, topic: it.topic, correct: 0, total: 0 };
    t.total += 1;
    if (it.correct) t.correct += 1;
    perTopic.set(key, t);
  }
  return {
    perSubject: [...perSubject.values()].map((s) => ({ subject: s.subject, correct: s.correct, total: s.total, percent: percent(s.correct, s.total), weightedPercent: percent(s.weighted, s.weightTotal) })),
    perTopic: [...perTopic.values()].map((t) => ({ ...t, percent: percent(t.correct, t.total) })),
  };
}

/**
 * Recommendations from this attempt and the ones before it: weak topics first (marked persistent when they were
 * weak last time too), then the subjects that fell or rose since their previous attempt, then the strong topics
 * that are ready for harder work. Structured — the interface renders it in the student's language.
 */
function recommend(summary, past) {
  const recs = [];
  const prevTopic = new Map();
  const prevSubject = new Map();
  for (const r of past) {
    for (const t of r.perTopic || []) if (!prevTopic.has(`${t.subject}.${t.topic}`)) prevTopic.set(`${t.subject}.${t.topic}`, t.percent);
    for (const s of r.perSubject || []) if (!prevSubject.has(s.subject)) prevSubject.set(s.subject, s.percent);
  }
  const weak = summary.perTopic.filter((t) => t.percent < WEAK).sort((a, b) => a.percent - b.percent);
  for (const t of weak) {
    const before = prevTopic.get(`${t.subject}.${t.topic}`);
    recs.push({ kind: 'weak_topic', subject: t.subject, topic: t.topic, percent: t.percent, persistent: before !== undefined && before < WEAK, priority: 'high' });
  }
  for (const s of summary.perSubject) {
    const before = prevSubject.get(s.subject);
    if (before === undefined) continue;
    const delta = s.percent - before;
    if (delta <= -10) recs.push({ kind: 'subject_down', subject: s.subject, delta, priority: 'high' });
    else if (delta >= 10) recs.push({ kind: 'subject_up', subject: s.subject, delta, priority: 'low' });
  }
  for (const t of summary.perTopic.filter((x) => x.percent >= STRONG && x.total >= 2)) {
    recs.push({ kind: 'strong_topic', subject: t.subject, topic: t.topic, percent: t.percent, priority: 'low' });
  }
  if (!weak.length && summary.perSubject.every((s) => s.percent >= STRONG)) recs.push({ kind: 'ready_harder', priority: 'low' });
  return recs;
}

/** Scores a submitted test, saves the attempt and returns the full result with the review of every question. */
export async function submitTest(userId, sessionId, { answers, durationSec }) {
  const store = await getStore();
  const session = await store.get('test_sessions', sessionId);
  if (!session || session.userId !== userId) throw notFound('Тест не найден — начните заново', 'TEST_NOT_FOUND');
  if (Date.parse(session.expiresAt) < Date.now()) {
    await store.remove('test_sessions', sessionId);
    throw badRequest('Время на тест истекло — начните заново', 'TEST_EXPIRED');
  }
  const given = answers && typeof answers === 'object' ? answers : {};
  // `answers` holds the positions the student saw; `chosen` is kept as the option's index in the bank, so the review
  // can be shown later in any language.
  const items = session.items.map(({ qid, order }) => {
    const q = QUESTION_BY_ID.get(qid);
    const raw = given[qid];
    const shown = Number.isInteger(raw) && raw >= 0 && raw < order.length ? raw : null;
    const chosen = shown === null ? null : order[shown];
    return { qid, subject: q.subject, topic: q.topic, difficulty: q.difficulty, chosen, correct: chosen === q.answer };
  });
  const answered = items.filter((i) => i.chosen !== null).length;
  if (!answered) throw badRequest('Ответьте хотя бы на один вопрос', 'TEST_EMPTY');

  const past = await previousResults(userId);
  const summary = summarize(items);
  const correct = items.filter((i) => i.correct).length;
  const weightTotal = items.reduce((n, i) => n + i.difficulty, 0);
  const weighted = items.filter((i) => i.correct).reduce((n, i) => n + i.difficulty, 0);
  const result = {
    userId,
    sessionId,
    subjects: session.subjects,
    lang: session.lang,
    items,
    perSubject: summary.perSubject,
    perTopic: summary.perTopic,
    score: correct,
    total: items.length,
    answered,
    percent: percent(correct, items.length),
    weightedPercent: percent(weighted, weightTotal),
    durationSec: Math.max(0, Math.min(6 * 3600, Math.round(Number(durationSec) || 0))),
    recommendations: recommend(summary, past),
    previousId: past[0]?.id || null,
    at: nowIso(),
  };
  const id = `tr_${crypto.randomUUID()}`;
  await store.set('test_results', id, result);
  await store.remove('test_sessions', sessionId);
  return withReview({ ...result, id }, session.lang);
}

/** The result as the student sees it: every question with their answer, the right one and the explanation. */
function withReview(result, lang) {
  const language = LANGS.includes(lang) ? lang : result.lang || 'ru';
  const { userId: _owner, items, ...rest } = result;
  return {
    ...rest,
    review: items.map((it) => {
      const q = QUESTION_BY_ID.get(it.qid);
      // A question removed from the bank since the attempt: keep the score, skip the text.
      if (!q) return { qid: it.qid, subject: it.subject, topic: it.topic, difficulty: it.difficulty, correct: it.correct, missing: true };
      return {
        qid: it.qid,
        subject: it.subject,
        topic: it.topic,
        difficulty: it.difficulty,
        correct: it.correct,
        skipped: it.chosen === null,
        text: text(q.text, language),
        yourAnswer: it.chosen === null ? null : text(q.options[it.chosen], language),
        rightAnswer: text(q.options[q.answer], language),
        explanation: text(q.explain, language),
      };
    }),
  };
}

export async function listResults(userId, limit = 20) {
  const rows = await previousResults(userId, Math.min(50, limit));
  return rows.map((r) => ({ id: r.id, at: r.at, subjects: r.subjects, score: r.score, total: r.total, percent: r.percent, weightedPercent: r.weightedPercent, perSubject: r.perSubject, durationSec: r.durationSec }));
}

export async function getResult(userId, id, lang) {
  const store = await getStore();
  const r = await store.get('test_results', id);
  if (!r || r.userId !== userId) throw notFound('Результат не найден', 'TEST_RESULT_NOT_FOUND');
  return withReview(r, lang);
}
