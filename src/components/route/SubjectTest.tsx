// «Тест по предметам»: UniRoute's own diagnostic on the subjects the student chose (from the profile, or the pair of
// their field of study). The server picks the questions — easier or harder per topic after the previous attempts —
// and scores them; this component runs the test and shows the result: subjects, topics, what to study next, and
// every question with its explanation. Weak topics can go straight into «Задачи».
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookCheck, CalendarPlus, Check, ChevronDown, Clock, FlaskConical, Loader2, RotateCcw, TrendingDown, TrendingUp, X } from 'lucide-react';
import type { ApplicantProfile } from '../../types';
import type { PlannedTask } from '../../utils/route';
import { SUBJECTS, SUBJECT_IDS, detectSubjects } from '../../../shared/data/subjectCatalog.js';
import { testsApi, type Recommendation, type StartedTest, type TestResult, type TestResultSummary } from '../../lib/testsApi';
import { errorText } from '../../lib/errorText';
import { useI18n } from '../../i18n/I18nContext';
import { formatDate } from '../planner/ui';
import { Sub } from './parts';

type Lang = 'ru' | 'kk' | 'en';
const pick = (t: { ru: string; kk: string; en: string }, lang: Lang) => t[lang] || t.ru;
const STRONG = 80;
const WEAK = 60;

/** The date `days` from now (YYYY-MM-DD) — the due date of tasks made from weak topics. */
const dayIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const tone = (percent: number) => (percent >= STRONG ? 'var(--tier-safety)' : percent >= WEAK ? 'var(--signal)' : 'var(--danger)');

/** A percentage as a thin bar with the number, coloured strong / middle / weak. */
const Bar: React.FC<{ percent: number; label: string; sub?: string }> = ({ percent, label, sub }) => (
  <div>
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-slate-800 dark:text-zinc-100 min-w-0 truncate">{label}</span>
      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white shrink-0">
        {percent}%{sub ? <span className="text-slate-500 dark:text-zinc-400 font-normal"> · {sub}</span> : null}
      </span>
    </div>
    <div className="mt-1.5 h-1.5 rounded-[3px] bg-slate-100 dark:bg-zinc-800 overflow-hidden" aria-hidden>
      <div className="h-full rounded-[3px] transition-[width] duration-700" style={{ width: `${Math.max(3, percent)}%`, background: tone(percent) }} />
    </div>
  </div>
);

interface Props {
  profile: ApplicantProfile;
  createTasks: (tasks: PlannedTask[]) => Promise<void>;
}

export const SubjectTest: React.FC<Props> = ({ profile, createTasks }) => {
  const { t, lang: uiLang } = useI18n();
  const lang = uiLang as Lang;
  const detected = useMemo(() => detectSubjects(profile), [profile]);
  const [selected, setSelected] = useState<string[]>(detected.subjects);
  const [phase, setPhase] = useState<'setup' | 'running' | 'result'>('setup');
  const [history, setHistory] = useState<TestResultSummary[] | null>(null);
  const [test, setTest] = useState<StartedTest | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [busy, setBusy] = useState<'start' | 'submit' | 'open' | 'tasks' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const subjectName = (id: string) => (SUBJECTS[id] ? pick(SUBJECTS[id].name, lang) : id);
  const topicName = (subject: string, topic: string) => {
    const t2 = SUBJECTS[subject]?.topics[topic];
    return t2 ? pick(t2.name, lang) : topic;
  };

  useEffect(() => {
    let alive = true;
    testsApi.results().then(
      (rows) => alive && setHistory(rows),
      () => alive && setHistory([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? cur : [...cur, id]));

  // The subjects are passed in (not read from state) so «Пройти заново» can start right after setSelected.
  const start = async (subjects: string[] = selected) => {
    setError(null);
    setBusy('start');
    try {
      const started = await testsApi.start(subjects);
      setTest(started);
      setAnswers({});
      setIndex(0);
      setStartedAt(Date.now());
      setPhase('running');
      setReviewOpen(false);
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!test) return;
    const unanswered = test.questions.length - Object.keys(answers).length;
    if (unanswered > 0 && !window.confirm(t('st.confirmFinish', { n: unanswered }))) return;
    setError(null);
    setBusy('submit');
    try {
      const res = await testsApi.submit(test.sessionId, answers, Math.round((Date.now() - startedAt) / 1000));
      setResult(res);
      setPhase('result');
      setTest(null);
      setHistory((h) => [{ id: res.id, at: res.at, subjects: res.subjects, score: res.score, total: res.total, percent: res.percent, weightedPercent: res.weightedPercent, perSubject: res.perSubject, durationSec: res.durationSec }, ...(h || [])]);
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const openResult = async (id: string) => {
    setError(null);
    setBusy('open');
    try {
      setResult(await testsApi.result(id));
      setPhase('result');
      setReviewOpen(false);
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const weakTopics = (result?.recommendations || []).filter((r): r is Extract<Recommendation, { kind: 'weak_topic' }> => r.kind === 'weak_topic');

  const addWeakToTasks = async () => {
    const due = dayIn(7);
    setBusy('tasks');
    try {
      await createTasks(
        weakTopics.map((w) => ({
          title: t('st.task.title', { topic: topicName(w.subject, w.topic), subject: subjectName(w.subject) }),
          description: pick(SUBJECTS[w.subject].topics[w.topic].advice, lang),
          category: 'other',
          dueDate: due,
          source: 'subject_test',
        })),
      );
    } catch (err) {
      setError(errorText(err, t, lang));
    } finally {
      setBusy(null);
    }
  };

  const recText = (r: Recommendation) => {
    switch (r.kind) {
      case 'weak_topic':
        return `${t('st.rec.weak', { topic: topicName(r.subject, r.topic), subject: subjectName(r.subject), percent: r.percent })} ${pick(SUBJECTS[r.subject].topics[r.topic].advice, lang)}${r.persistent ? ` ${t('st.rec.persistent')}` : ''}`;
      case 'subject_down':
        return t('st.rec.down', { subject: subjectName(r.subject), delta: Math.abs(r.delta) });
      case 'subject_up':
        return t('st.rec.up', { subject: subjectName(r.subject), delta: r.delta });
      case 'strong_topic':
        return t('st.rec.strong', { topic: topicName(r.subject, r.topic), percent: r.percent });
      case 'ready_harder':
        return t('st.rec.harder');
    }
  };

  // ------------------------------------------------------------------ running
  if (phase === 'running' && test) {
    const q = test.questions[index];
    const chosen = answers[q.id];
    const last = index === test.questions.length - 1;
    const done = Object.keys(answers).length;
    return (
      <section className="ar-card p-5 sm:p-6" aria-labelledby="st-question">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="ar-kicker">{t('st.question', { n: index + 1, total: test.questions.length })}</p>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(t('st.confirmQuit'))) setPhase('setup');
            }}
            className="ar-btn ar-btn-quiet ar-btn-sm"
          >
            <X className="w-4 h-4" /> {t('st.quit')}
          </button>
        </div>
        <div className="mt-3 h-1 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden" aria-hidden>
          <div className="h-full bg-[var(--brand)] transition-[width] duration-300" style={{ width: `${(done / test.questions.length) * 100}%` }} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-4">
          <span className="ar-badge ar-badge-blue">{subjectName(q.subject)}</span>
          <span className="ar-badge">{topicName(q.subject, q.topic)}</span>
          <span className="ar-badge" title={t(`st.difficulty.${q.difficulty}`)}>
            {'●'.repeat(q.difficulty)}
            {'○'.repeat(3 - q.difficulty)} <span className="sr-only">{t(`st.difficulty.${q.difficulty}`)}</span>
          </span>
        </div>
        <fieldset className="mt-4">
          <legend id="st-question" className="text-[17px] sm:text-lg font-semibold text-slate-950 dark:text-white leading-snug [text-wrap:pretty]">
            {q.text}
          </legend>
          <div className="mt-4 grid gap-2">
            {q.options.map((option, i) => (
              <label key={i} className={`flex items-start gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-colors ${chosen === i ? 'border-[var(--brand)] bg-blue-50/60 dark:bg-blue-500/10' : 'border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-subtle)]'}`}>
                <input type="radio" name={q.id} checked={chosen === i} onChange={() => setAnswers((a) => ({ ...a, [q.id]: i }))} className="mt-1 accent-[var(--brand)]" />
                <span className="text-sm text-slate-800 dark:text-zinc-100 leading-relaxed">{option}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="ar-notice ar-notice-error mt-4">
            {error}
          </p>
        )}
        {/* Phone: the counter on its own line, Back and Next at the two edges below it; wider: one row. */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3 mt-5 pt-4 border-t border-[var(--line)]">
          <span className="w-full sm:w-auto sm:order-2 text-center text-xs text-slate-500 dark:text-zinc-400 tabular-nums">{t('st.answered', { n: done, total: test.questions.length })}</span>
          <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="ar-btn ar-btn-secondary ar-btn-sm sm:order-1">
            <ArrowLeft className="w-4 h-4" /> {t('st.prev')}
          </button>
          {last ? (
            <button type="button" onClick={submit} disabled={busy !== null} aria-busy={busy === 'submit'} className="ar-btn ar-btn-primary ar-btn-sm sm:order-3">
              {busy === 'submit' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} {t('st.finish')}
            </button>
          ) : (
            <button type="button" onClick={() => setIndex((i) => i + 1)} className="ar-btn ar-btn-primary ar-btn-sm sm:order-3">
              {t('st.next')} <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>
    );
  }

  // ------------------------------------------------------------------ result
  if (phase === 'result' && result) {
    return (
      <section className="ar-card p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="ar-kicker">{t('st.result.kicker', { date: formatDate(result.at, lang) })}</p>
            <h2 className="text-[1.375rem] font-semibold text-slate-950 dark:text-white mt-2">{result.subjects.map(subjectName).join(' + ')}</h2>
          </div>
          <div className="flex items-end gap-5">
            <div className="text-right">
              <p className="text-4xl font-semibold leading-none text-slate-950 dark:text-white">{result.percent}%</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{t('st.result.score', { score: result.score, total: result.total })}</p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-semibold leading-none text-slate-700 dark:text-zinc-200">{result.weightedPercent}%</p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{t('st.result.weighted')}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <Sub>{t('st.bySubject')}</Sub>
            {result.perSubject.map((s) => (
              <Bar key={s.subject} label={subjectName(s.subject)} percent={s.percent} sub={`${s.correct}/${s.total}`} />
            ))}
          </div>
          <div className="space-y-2">
            <Sub>{t('st.byTopic')}</Sub>
            <ul className="space-y-1.5">
              {result.perTopic.map((tp) => (
                <li key={`${tp.subject}.${tp.topic}`} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-slate-700 dark:text-zinc-200">
                    {topicName(tp.subject, tp.topic)} <span className="text-xs text-slate-400 dark:text-zinc-500">· {subjectName(tp.subject)}</span>
                  </span>
                  <span className={`ar-badge shrink-0 ${tp.percent >= STRONG ? 'ar-badge-green' : tp.percent < WEAK ? 'ar-badge-rose' : 'ar-badge-signal'}`}>
                    {tp.correct}/{tp.total}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {result.recommendations.length > 0 && (
          <div className="ar-callout p-5 pl-6">
            <Sub>{t('st.recs')}</Sub>
            <ul className="mt-2.5 space-y-2.5">
              {result.recommendations.map((r, i) => (
                <li key={i} className="text-sm text-slate-800 dark:text-zinc-100 leading-relaxed flex gap-2.5">
                  {r.kind === 'subject_up' ? <TrendingUp className="w-4 h-4 text-[var(--tier-safety)] shrink-0 mt-0.5" /> : r.kind === 'subject_down' || r.kind === 'weak_topic' ? <TrendingDown className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" /> : <BookCheck className="w-4 h-4 text-[var(--signal)] shrink-0 mt-0.5" />}
                  <span>{recText(r)}</span>
                </li>
              ))}
            </ul>
            {weakTopics.length > 0 && (
              <button type="button" onClick={addWeakToTasks} disabled={busy !== null} aria-busy={busy === 'tasks'} className="ar-btn ar-btn-secondary ar-btn-sm mt-4">
                {busy === 'tasks' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />} {t('st.addTasks', { n: weakTopics.length })}
              </button>
            )}
          </div>
        )}

        <div>
          <button type="button" onClick={() => setReviewOpen((o) => !o)} aria-expanded={reviewOpen} className="ar-btn ar-btn-quiet ar-btn-sm -ml-2">
            {t('st.review')} <ChevronDown className={`w-4 h-4 transition-transform ${reviewOpen ? 'rotate-180' : ''}`} />
          </button>
          {reviewOpen && (
            <ol className="mt-3 space-y-3 animate-fadeIn">
              {result.review.map((r, i) => (
                <li key={r.qid} className={`rounded-xl border p-4 ${r.correct ? 'border-[var(--line)]' : 'border-rose-200 dark:border-rose-500/30'}`}>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {i + 1}. {subjectName(r.subject)} · {topicName(r.subject, r.topic)}
                  </p>
                  {r.missing ? (
                    <p className="text-sm text-slate-500 mt-1">{t('st.removed')}</p>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-slate-900 dark:text-white mt-1 leading-relaxed">{r.text}</p>
                      <p className={`text-sm mt-2 ${r.correct ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                        {t('st.yourAnswer')}: {r.skipped ? t('st.skipped') : r.yourAnswer}
                      </p>
                      {!r.correct && (
                        <p className="text-sm text-slate-800 dark:text-zinc-100 mt-0.5">
                          {t('st.rightAnswer')}: <strong className="font-semibold">{r.rightAnswer}</strong>
                        </p>
                      )}
                      <p className="text-xs text-slate-600 dark:text-zinc-300 mt-2 leading-relaxed">{r.explanation}</p>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-4 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={() => {
              setSelected(result.subjects);
              void start(result.subjects);
            }}
            disabled={busy !== null}
            className="ar-btn ar-btn-primary ar-btn-sm"
          >
            <RotateCcw className="w-4 h-4" /> {t('st.retake')}
          </button>
          <button type="button" onClick={() => setPhase('setup')} className="ar-btn ar-btn-secondary ar-btn-sm">
            {t('st.other')}
          </button>
        </div>
        {error && (
          <p role="alert" className="ar-notice ar-notice-error">
            {error}
          </p>
        )}
      </section>
    );
  }

  // ------------------------------------------------------------------ setup
  return (
    <section className="ar-card p-5 sm:p-6 space-y-5">
      <div>
        <p className="ar-kicker">{t('st.kicker')}</p>
        <h2 className="text-[1.375rem] font-semibold text-slate-950 dark:text-white mt-2 [text-wrap:balance]">{t('st.title')}</h2>
        <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1.5 leading-relaxed max-w-3xl">{t('st.lead')}</p>
      </div>

      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('st.subjects')}</p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{detected.source === 'profile' ? t('st.fromProfile') : detected.source === 'major' ? t('st.fromMajor') : t('st.chooseHint')}</p>
        <div className="flex flex-wrap gap-2 mt-3" role="group" aria-label={t('st.subjects')}>
          {SUBJECT_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={selected.includes(id)} onClick={() => toggle(id)} className="ar-chip">
              {selected.includes(id) && <Check className="w-3.5 h-3.5" />} {subjectName(id)}
            </button>
          ))}
        </div>
        {detected.unknown.length > 0 && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2.5">{t('st.unknown', { list: detected.unknown.join(', ') })}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void start()} disabled={!selected.length || busy !== null} aria-busy={busy === 'start'} className="ar-btn ar-btn-primary">
          {busy === 'start' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />} {t('st.start')}
        </button>
        <span className="text-xs text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> {t('st.duration')}
        </span>
      </div>
      {error && (
        <p role="alert" className="ar-notice ar-notice-error">
          {error}
        </p>
      )}
      <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('st.disclaimer')}</p>

      <div className="border-t border-[var(--line)] pt-4">
        <Sub>{t('st.history')}</Sub>
        {history === null ? (
          <div className="skeleton h-10 mt-2" />
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-2">{t('st.historyEmpty')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {history.slice(0, 6).map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <span className="text-xs text-slate-500 dark:text-zinc-400 w-24 shrink-0">{formatDate(h.at, lang, { day: 'numeric', month: 'short' })}</span>
                <span className="flex-1 min-w-0 text-sm text-slate-800 dark:text-zinc-100 truncate">{h.perSubject.map((s) => `${subjectName(s.subject)} ${s.percent}%`).join(' · ')}</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-sm tabular-nums font-medium text-slate-900 dark:text-white">
                  <span className="w-2 h-2 rounded-full" style={{ background: tone(h.percent) }} aria-hidden />
                  {h.percent}%
                </span>
                <button type="button" onClick={() => openResult(h.id)} disabled={busy !== null} className="ar-link text-xs min-h-8">
                  {t('st.open')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
