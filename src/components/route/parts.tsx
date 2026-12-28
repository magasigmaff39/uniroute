// Building blocks of «Мой путь»: stage markers, «what decides admission», exams with a preparation plan,
// the «before → after» view of a changed decision and the official links of a university.
import { uniShort } from '../../utils/uniName';
import React, { useState } from 'react';
import { Check, ArrowRight, Plus, Minus, CalendarPlus, Loader2, ExternalLink } from 'lucide-react';
import type { University } from '../../types';
import { UNIVERSITY_BY_ID } from '../../data/universities';
import { useI18n } from '../../i18n/I18nContext';
import { DECIDES, prepPlanTasks, type ExamNeed, type InstitutionKind, type PlannedTask, type RouteDiff, type Weight } from '../../utils/route';
import { formatDate } from '../planner/ui';
import { costText } from './labels';
import { PRACTICE_TESTS } from '../../../shared/data/practiceTests.js';

/** Marker of a stage on the route line: done — a check, current — the route's diamond, later — a hollow diamond. */
export const StageMark: React.FC<{ status: 'done' | 'current' | 'upcoming' }> = ({ status }) => (
  <span className="relative z-10 w-5 h-5 flex items-center justify-center shrink-0 bg-[var(--surface-raised)]">
    {status === 'done' ? (
      <Check className="w-4 h-4 text-[var(--tier-safety)]" />
    ) : (
      <span aria-hidden className={`rotate-45 ${status === 'current' ? 'w-2.5 h-2.5 bg-[var(--signal)]' : 'w-2 h-2 border border-[var(--line-strong)] bg-[var(--surface-raised)]'}`} />
    )}
  </span>
);

/** A small heading inside a stage or a decision. */
export const Sub: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => <p className={`ar-micro text-slate-500 dark:text-zinc-400 ${className}`}>{children}</p>;

const WEIGHT_LEVEL: Record<Weight, number> = { decisive: 4, important: 3, counts: 2, rarely: 1 };

/** How much a factor weighs: four short bars in the brand colour, the label next to them. */
const WeightBars: React.FC<{ weight: Weight }> = ({ weight }) => (
  <span className="flex gap-0.5 shrink-0" aria-hidden>
    {[1, 2, 3, 4].map((i) => (
      <span key={i} className={`w-2.5 h-1.5 rounded-[2px] ${i <= WEIGHT_LEVEL[weight] ? 'bg-[var(--brand)]' : 'bg-slate-200 dark:bg-zinc-700'}`} />
    ))}
  </span>
);

/** «What decides admission» for the kinds of institutions on the route — qualitative, with a reminder to check the rules. */
export const DecidesList: React.FC<{ kinds: InstitutionKind[] }> = ({ kinds }) => {
  const { t } = useI18n();
  if (!kinds.length) return null;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {kinds.slice(0, 4).map((kind) => (
        <div key={kind} className="rounded-xl border border-[var(--line)] p-4">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t(`route.kind.${kind}`)}</p>
          <ul className="mt-3 space-y-2.5">
            {DECIDES[kind].map(({ factor, weight }) => (
              <li key={factor} className="text-sm">
                <span className="block text-slate-700 dark:text-zinc-200 leading-snug [overflow-wrap:anywhere]">{t(`route.factor.${factor}`)}</span>
                <span className="flex items-center gap-2 mt-1">
                  <WeightBars weight={weight} />
                  <span className="text-xs text-slate-500 dark:text-zinc-400">{t(`route.weight.${weight}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="md:col-span-2 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('route.decides.note')}</p>
    </div>
  );
};

const STATUS_BADGE: Record<ExamNeed['status'], string> = { done: 'ar-badge-green', gap: 'ar-badge-amber', todo: '' };

/** One exam of the route: why, where the applicant stands, which universities ask for it and a plan into the tasks. */
export const ExamCard: React.FC<{ exam: ExamNeed; onCreatePlan?: (tasks: PlannedTask[]) => Promise<void>; planned?: boolean; onOpenPractice?: () => void }> = ({ exam, onCreatePlan, planned, onOpenPractice }) => {
  const { t, tx, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<number | null>(null);
  const unis = exam.universities.map((id) => uniShort(UNIVERSITY_BY_ID.get(id))).filter(Boolean) as string[];
  // The earliest exam date that still leaves a week to prepare (fixed for the life of the card).
  const [minDate] = useState(() => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10));
  const preview = date ? prepPlanTasks(exam, date, t, tx) : [];

  const create = async () => {
    if (!onCreatePlan || !preview.length) return;
    setBusy(true);
    try {
      await onCreatePlan(preview);
      setCreated(preview.length);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{t(`route.exam.${exam.id}`)}</p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{t(`route.exam.${exam.id}.why`)}</p>
        </div>
        <span className="flex flex-wrap gap-1.5 shrink-0">
          <span className={`ar-badge ${exam.level === 'required' ? 'ar-badge-blue' : ''}`}>{t(`route.examLevel.${exam.level}`)}</span>
          {exam.level !== 'later' && <span className={`ar-badge ${STATUS_BADGE[exam.status]}`}>{t(`route.examStatus.${exam.status}`)}</span>}
        </span>
      </div>
      {(exam.current || exam.target || exam.weeks) && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-xs">
          {exam.current && (
            <div className="flex gap-1.5">
              <dt className="text-slate-500 dark:text-zinc-400">{t('route.exam.current')}</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">{exam.current}</dd>
            </div>
          )}
          {exam.target && (
            <div className="flex gap-1.5">
              <dt className="text-slate-500 dark:text-zinc-400">{t('route.exam.target')}</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">{exam.target}</dd>
            </div>
          )}
          {exam.weeks && exam.status !== 'done' && (
            <div className="flex gap-1.5">
              <dt className="text-slate-500 dark:text-zinc-400">{t('route.exam.prep')}</dt>
              <dd className="font-medium text-slate-900 dark:text-white">{t('route.exam.weeks', { n: exam.weeks, h: exam.hoursPerWeek || 0 })}</dd>
            </div>
          )}
        </dl>
      )}
      {onOpenPractice && PRACTICE_TESTS.some((x) => x.exam === exam.id) && (
        <button type="button" onClick={onOpenPractice} className="ar-link text-xs mt-2 min-h-8">
          <ExternalLink className="w-3.5 h-3.5" /> {t('route.practice.fromExam', { n: PRACTICE_TESTS.filter((x) => x.exam === exam.id).length })}
        </button>
      )}
      {unis.length > 0 && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 leading-relaxed">{t('route.exam.for', { list: unis.slice(0, 5).join(', ') + (unis.length > 5 ? ` +${unis.length - 5}` : '') })}</p>}

      {onCreatePlan && exam.level !== 'later' && exam.status !== 'done' && (
        <div className="mt-3">
          {created !== null || planned ? (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> {created !== null ? t('route.prep.created', { n: created }) : t('route.prep.exists')}
            </p>
          ) : !open ? (
            <button type="button" onClick={() => setOpen(true)} className="ar-btn ar-btn-secondary ar-btn-sm">
              <CalendarPlus className="w-3.5 h-3.5" /> {t('route.prep.cta')}
            </button>
          ) : (
            <div className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--line)] p-3 space-y-3 animate-fadeIn">
              <label className="block">
                <span className="ar-label">{t('route.prep.date')}</span>
                <input type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} className="ar-input mt-1.5 max-w-xs" />
                <span className="ar-hint block mt-1">{t('route.prep.dateHint')}</span>
              </label>
              {preview.length > 0 && (
                <ol className="space-y-1.5 text-xs">
                  {preview.map((task, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-mono tabular-nums text-slate-400 dark:text-zinc-500 shrink-0 w-20">{formatDate(task.dueDate, lang, { day: 'numeric', month: 'short' })}</span>
                      <span className="text-slate-700 dark:text-zinc-200">{task.title}</span>
                    </li>
                  ))}
                </ol>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={create} disabled={!preview.length || busy} aria-busy={busy} className="ar-btn ar-btn-primary ar-btn-sm">
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} {t('route.prep.create', { n: preview.length || 0 })}
                </button>
                <button type="button" onClick={() => setOpen(false)} className="ar-btn ar-btn-quiet ar-btn-sm">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
};

/** «What changes»: the consequences of a new decision, shown before the applicant confirms it. */
export const DiffView: React.FC<{ diff: RouteDiff }> = ({ diff }) => {
  const { t, lang } = useI18n();
  const name = (id: string) => uniShort(UNIVERSITY_BY_ID.get(id)) || id;
  const rows: { tone: 'add' | 'remove' | 'info'; text: string }[] = [];
  if (diff.step) rows.push({ tone: 'info', text: t('route.diff.step', { from: t(`route.step.${diff.step[0]}`), to: t(`route.step.${diff.step[1]}`) }) });
  if (diff.goal) rows.push({ tone: 'info', text: t('route.diff.goal', { goal: t(`goal.${diff.goal[1]}`) }) });
  diff.examsAdded.forEach((e) => rows.push({ tone: 'add', text: t('route.diff.examAdded', { exam: t(`route.exam.${e}`) }) }));
  diff.examsRemoved.forEach((e) => rows.push({ tone: 'remove', text: t('route.diff.examRemoved', { exam: t(`route.exam.${e}`) }) }));
  diff.kindsAdded.forEach((k) => rows.push({ tone: 'add', text: t('route.diff.kindAdded', { kind: t(`route.kind.${k}`) }) }));
  diff.kindsRemoved.forEach((k) => rows.push({ tone: 'remove', text: t('route.diff.kindRemoved', { kind: t(`route.kind.${k}`) }) }));
  if (diff.newMisfits.length) rows.push({ tone: 'remove', text: t('route.diff.misfits', { list: diff.newMisfits.map(name).join(', ') }) });
  if (diff.fixedMisfits.length) rows.push({ tone: 'add', text: t('route.diff.fixed', { list: diff.fixedMisfits.map(name).join(', ') }) });
  if (JSON.stringify(diff.cost.before) !== JSON.stringify(diff.cost.after)) rows.push({ tone: 'info', text: t('route.diff.cost', { from: costText(diff.cost.before, t, lang), to: costText(diff.cost.after, t, lang) }) });
  if (diff.trajectoryChanged && !diff.step) rows.push({ tone: 'info', text: t('route.diff.trajectory') });
  if (!rows.length) rows.push({ tone: 'info', text: t('route.diff.nothing') });

  const icon = (tone: 'add' | 'remove' | 'info') =>
    tone === 'add' ? <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : tone === 'remove' ? <Minus className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" /> : <ArrowRight className="w-3.5 h-3.5 text-[var(--signal-ink)]" />;
  return (
    <ul className="space-y-2" aria-live="polite">
      {rows.map((row, i) => (
        <li key={i} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-200 leading-snug">
          <span className="mt-0.5 w-5 h-5 rounded-md border border-[var(--line)] flex items-center justify-center shrink-0">{icon(row.tone)}</span>
          <span className="min-w-0">{row.text}</span>
        </li>
      ))}
    </ul>
  );
};

/** Official links of a university as compact buttons. */
export const OfficialLinks: React.FC<{ uni: University }> = ({ uni }) => {
  const { t } = useI18n();
  const links = [
    [uni.links?.website || uni.officialPortalUrl, t('route.link.website')],
    [uni.links?.admissions && uni.links.admissions !== uni.links.website ? uni.links.admissions : '', t('route.link.admissions')],
    [uni.links?.instagram || '', 'Instagram'],
    [uni.links?.telegram || '', 'Telegram'],
  ].filter(([href]) => Boolean(href)) as [string, string][];
  return (
    <div className="flex flex-wrap gap-1.5">
      {links.map(([href, label]) => (
        <a key={href} href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 min-h-8 px-2.5 rounded-lg border border-[var(--line-strong)] bg-[var(--surface-raised)] text-xs font-medium text-slate-700 dark:text-zinc-300 hover:border-slate-400 hover:text-slate-900 dark:hover:border-zinc-600 dark:hover:text-white transition">
          <ExternalLink className="w-3.5 h-3.5" /> {label}
        </a>
      ))}
    </div>
  );
};
