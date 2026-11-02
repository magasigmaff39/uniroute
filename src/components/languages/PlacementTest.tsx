import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw, Timer } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { PLACEMENT_QUESTIONS } from '../../data/placementTest';
import { scorePlacement } from '../../../shared/logic/language.js';
import { CEFR_DESCRIPTIONS, CEFR_LEVELS } from '../../../shared/data/languages.js';

interface PlacementTestProps {
  /** Level saved earlier (shown before the test starts) */
  savedLevel?: string;
  onResult: (level: string, right: number) => void;
  onPlan: (level: string) => void;
}

/** 24 questions, one at a time; the result is a CEFR estimate that feeds the study-time calculator. */
export const PlacementTest: React.FC<PlacementTestProps> = ({ savedLevel, onResult, onPlan }) => {
  const { t } = useI18n();
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!started || finished) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [started, finished]);

  const result = useMemo(() => (finished ? scorePlacement(PLACEMENT_QUESTIONS, answers) : null), [finished, answers]);
  const q = PLACEMENT_QUESTIONS[index];
  const elapsed = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  const clock = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;

  const start = () => {
    setStarted(true);
    setFinished(false);
    setIndex(0);
    setAnswers({});
    setStartedAt(Date.now());
    setNow(Date.now());
  };

  const finish = () => {
    const r = scorePlacement(PLACEMENT_QUESTIONS, answers);
    setFinished(true);
    onResult(r.level, r.right);
  };

  if (!started) {
    return (
      <div className="ar-card p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('lang.test.title')}</h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t('lang.test.text', { n: PLACEMENT_QUESTIONS.length })}</p>
        </div>
        {savedLevel && (
          <p className="ar-notice">
            {t('lang.test.saved', { level: savedLevel })}
          </p>
        )}
        <button type="button" onClick={start} className="ar-btn ar-btn-primary">
          {t(savedLevel ? 'lang.test.retake' : 'lang.test.start')} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (finished && result) {
    const level = result.level === 'A0' ? 'A1' : result.level;
    return (
      <div className="ar-card p-5 sm:p-6 space-y-5 animate-fadeIn">
        <div className="flex flex-wrap items-center gap-4">
          <span className="w-20 h-20 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-display text-3xl font-bold">{result.level === 'A0' ? '<A1' : result.level}</span>
          <div className="min-w-0 flex-1">
            <p className="ar-kicker">{t('lang.test.result')}</p>
            <p className="text-sm text-slate-700 dark:text-zinc-300 mt-1 leading-relaxed">{t(CEFR_DESCRIPTIONS[level as keyof typeof CEFR_DESCRIPTIONS])}</p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5">{t('lang.test.score', { right: result.right, total: result.total, time: clock })}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {CEFR_LEVELS.map((l) => {
            const b = result.perLevel[l];
            const ok = b.right >= Math.ceil(b.total * 0.75);
            return (
              <div key={l} className={`rounded-xl border px-2.5 py-2 text-center ${ok ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10' : 'border-[var(--line)]'}`}>
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">{l}</p>
                <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  {b.right}/{b.total}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('lang.test.disclaimer')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onPlan(level)} className="ar-btn ar-btn-primary">
            {t('lang.test.toPlan')} <ArrowRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={start} className="ar-btn ar-btn-secondary">
            <RotateCcw className="w-4 h-4" /> {t('lang.test.retake')}
          </button>
        </div>
      </div>
    );
  }

  const chosen = answers[q.id];
  const last = index === PLACEMENT_QUESTIONS.length - 1;
  return (
    <div className="ar-card p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-zinc-400">
        <span className="tabular-nums">{t('lang.test.question', { n: index + 1, total: PLACEMENT_QUESTIONS.length })}</span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Timer className="w-3.5 h-3.5" /> {clock}
        </span>
      </div>
      <div className="ar-progress" aria-hidden>
        <span style={{ width: `${((index + 1) / PLACEMENT_QUESTIONS.length) * 100}%` }} />
      </div>
      <p className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug" lang="en">
        {q.prompt}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={q.prompt}>
        {q.options.map((opt, i) => (
          <button key={opt} type="button" role="radio" aria-checked={chosen === i} onClick={() => setAnswers((a) => ({ ...a, [q.id]: i }))} className="ar-chip justify-start text-left min-h-11 whitespace-normal" lang="en">
            {chosen === i && <Check className="w-4 h-4 shrink-0" />}
            {opt}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className="ar-btn ar-btn-secondary">
          <ArrowLeft className="w-4 h-4" /> {t('common.back')}
        </button>
        <div className="flex items-center gap-2">
          {chosen === undefined && !last && (
            <button type="button" onClick={() => setIndex((i) => i + 1)} className="ar-btn ar-btn-quiet">
              {t('lang.test.dontKnow')}
            </button>
          )}
          <button type="button" onClick={() => (last ? finish() : setIndex((i) => i + 1))} disabled={chosen === undefined && last && Object.keys(answers).length === 0} className="ar-btn ar-btn-primary">
            {last ? t('lang.test.finish') : t('lang.test.next')} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
