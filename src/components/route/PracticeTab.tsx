// «Пробные тесты»: UniRoute's own diagnostic on the student's subjects (SubjectTest — short, for finding weak topics,
// not a copy of any exam), then the official practice tests for the exams of the route (and the other exams), with a
// log of the applicant's attempts. Official tests open on their organiser's site.
import React, { useState } from 'react';
import { SubjectTest } from './SubjectTest';
import { Check, ExternalLink, Plus, Trash2, X, MessageSquareText } from 'lucide-react';
import { PRACTICE_TESTS, NO_PUBLIC_TEST, type PracticeTest } from '../../../shared/data/practiceTests.js';
import { useI18n } from '../../i18n/I18nContext';
import { formatDate } from '../planner/ui';
import { Sub } from './parts';
import type { RouteActions } from './RouteSection';

const ALL_EXAMS = ['unt', 'ielts', 'sat', 'hsk', 'topik', 'internal', 'french', 'kt_master', 'gre_gmat'];
const today = () => new Date().toISOString().slice(0, 10);

const TestCard: React.FC<{ test: PracticeTest } & Pick<RouteActions, 'route' | 'logPractice'>> = ({ test, route, logPractice }) => {
  const { t, tx, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState('');
  const [date, setDate] = useState(today());
  const attempts = route.practice?.[test.id] || [];
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    logPractice(test.id, [{ date, ...(score.trim() ? { score: score.trim() } : {}) }, ...attempts].slice(0, 30));
    setOpen(false);
    setScore('');
  };
  return (
    <li className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx(test.name)}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{tx(test.provider)}</p>
        </div>
        <span className="flex flex-wrap gap-1.5 shrink-0">
          {test.official && <span className="ar-badge ar-badge-green">{t('route.practice.official')}</span>}
          <span className={`ar-badge ${test.cost === 'paid' ? 'ar-badge-amber' : ''}`}>{t(`route.practice.cost.${test.cost}`)}</span>
          <span className="ar-badge">{t(`route.practice.format.${test.format}`)}</span>
        </span>
      </div>
      <p className="text-sm text-slate-700 dark:text-zinc-200 mt-2 leading-relaxed">{tx(test.what)}</p>

      {attempts.length > 0 && (
        <ul className="mt-3 space-y-1">
          {attempts.slice(0, 5).map((a, i) => (
            <li key={`${a.date}-${i}`} className="flex items-center gap-3 text-xs">
              <Check className="w-3.5 h-3.5 text-[var(--tier-safety)] shrink-0" />
              <span className="text-slate-700 dark:text-zinc-200">
                {formatDate(a.date, lang)}
                {a.score ? ` · ${t('route.practice.result')}: ` : ''}
                {a.score && <strong className="font-mono font-semibold tabular-nums">{a.score}</strong>}
              </span>
              <button type="button" onClick={() => logPractice(test.id, attempts.filter((_, j) => j !== i))} aria-label={t('common.delete')} title={t('common.delete')} className="ar-btn ar-btn-icon !w-7 !h-7 !min-h-0 ml-auto">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {open ? (
        <form onSubmit={save} className="mt-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--line)] p-3 grid grid-cols-1 sm:grid-cols-[1fr_11rem_auto] gap-2 sm:items-end animate-fadeIn">
          <label className="min-w-0">
            <span className="ar-label">{t('route.practice.score')}</span>
            <input value={score} onChange={(e) => setScore(e.target.value)} placeholder={t('route.practice.scorePh')} className="ar-input mt-1.5" autoFocus />
          </label>
          <label>
            <span className="ar-label">{t('route.practice.date')}</span>
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} className="ar-input mt-1.5" />
          </label>
          <span className="flex gap-2">
            <button type="submit" className="ar-btn ar-btn-primary !min-h-11">
              <Check className="w-4 h-4" /> {t('common.save')}
            </button>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('common.cancel')} className="ar-btn ar-btn-quiet !min-h-11">
              <X className="w-4 h-4" />
            </button>
          </span>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2 mt-3">
          <a href={test.url} target="_blank" rel="noreferrer" className="ar-btn ar-btn-primary ar-btn-sm">
            <ExternalLink className="w-3.5 h-3.5" /> {t('route.practice.open')}
          </a>
          <button type="button" onClick={() => setOpen(true)} className="ar-btn ar-btn-secondary ar-btn-sm">
            <Plus className="w-3.5 h-3.5" /> {t('route.practice.log')}
          </button>
        </div>
      )}
    </li>
  );
};

export const PracticeTab: React.FC<RouteActions> = ({ view, route, profile, logPractice, openTab, createTasks }) => {
  const { t } = useI18n();
  const routeExams = view.exams.map((e) => e.id as string);
  const mine = ALL_EXAMS.filter((id) => routeExams.includes(id));
  const others = ALL_EXAMS.filter((id) => !routeExams.includes(id));
  const noPublic = routeExams.filter((id) => NO_PUBLIC_TEST.includes(id));
  const total = Object.values(route.practice || {}).reduce((n, list) => n + list.length, 0);

  const group = (id: string) => {
    const tests = PRACTICE_TESTS.filter((x) => x.exam === id);
    if (!tests.length) return null;
    return (
      <section key={id}>
        <Sub className="mb-2">{t(`route.exam.${id}`)}</Sub>
        <ul className="space-y-2.5">
          {tests.map((test) => (
            <TestCard key={test.id} test={test} route={route} logPractice={logPractice} />
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      <SubjectTest profile={profile} createTasks={createTasks} />
      <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-3xl leading-relaxed">{t('route.practice.lead')}</p>
      {total > 0 && <p className="text-sm text-slate-700 dark:text-zinc-200">{t('route.practice.total', { n: total })}</p>}

      {mine.length > 0 && (
        <div className="ar-card p-5 sm:p-6 space-y-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.practice.mine')}</h2>
          {mine.map(group)}
        </div>
      )}

      {noPublic.length > 0 && (
        <div className="ar-callout p-5 pl-6">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('route.practice.noPublicTitle', { list: noPublic.map((id) => t(`route.exam.${id}`)).join(', ') })}</p>
          <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1 leading-relaxed">{t('route.practice.noPublicText')}</p>
          <button type="button" onClick={() => openTab('check', 'exams')} className="ar-btn ar-btn-secondary ar-btn-sm mt-3">
            <MessageSquareText className="w-3.5 h-3.5" /> {t('route.practice.askDemo')}
          </button>
        </div>
      )}

      <div className="ar-card p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t(mine.length ? 'route.practice.others' : 'route.practice.all')}</h2>
        {others.map(group)}
      </div>

      <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('route.practice.note')}</p>
    </div>
  );
};
