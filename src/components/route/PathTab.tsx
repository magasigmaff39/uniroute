// «Путь»: where the applicant is, the route in years, and every stage with why it matters, what to do and
// what comes after it. Each stage opens the section that does the work.
import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Plus, GraduationCap, FolderOpen, ListChecks, PenLine, RotateCcw, NotebookPen, AlertTriangle, CalendarClock, CalendarPlus, Loader2 } from 'lucide-react';
import type { FitTier } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UniversityCrest } from '../ui/UniversityCrest';
import { TierBadge } from '../radar/parts';
import { daysText, formatDate } from '../planner/ui';
import { DecidesList, ExamCard, StageMark, Sub } from './parts';
import { decisionLabel } from './labels';
import { STEP_CATEGORY, UNT_SUBJECTS, applicationOf, decisionValue, type StageId } from '../../utils/route';
import type { RouteActions } from './RouteSection';

const STAGE_ACTION: Partial<Record<StageId, { icon: React.FC<{ className?: string }>; key: string }>> = {
  documents: { icon: FolderOpen, key: 'route.stage.documents.cta' },
  apply: { icon: ListChecks, key: 'route.stage.apply.cta' },
};

/** Current studies count towards the next admission: the session's exams go straight into the tasks. */
const NowBlock: React.FC<RouteActions> = ({ view, tasks }) => {
  const { t, lang } = useI18n();
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const session = tasks.tasks.filter((x) => x.source === 'route_session' && x.status !== 'done').sort((a, b) => ((a.dueDate || '') < (b.dueDate || '') ? -1 : 1));
  if (view.stage === 'graduate') return null;
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !date) return;
    setBusy(true);
    try {
      await tasks.create({ title: t('route.now.task', { subject: subject.trim() }), description: t('route.now.taskText'), category: 'other', dueDate: date, source: 'route_session' });
      setSubject('');
      setDate('');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ar-card p-5 sm:p-6">
      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.now.title')}</h2>
      <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1.5 leading-relaxed max-w-3xl">{t(`route.now.text.${view.stage}`)}</p>
      <form onSubmit={add} className="mt-4 flex flex-col sm:flex-row gap-2 sm:items-end">
        <label className="flex-1 min-w-0">
          <span className="ar-label">{t('route.now.subject')}</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('route.now.subjectPh')} className="ar-input mt-1.5" />
        </label>
        <label className="sm:w-48">
          <span className="ar-label">{t('route.now.date')}</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ar-input mt-1.5" />
        </label>
        <button type="submit" disabled={!subject.trim() || !date || busy} aria-busy={busy} className="ar-btn ar-btn-secondary !min-h-11">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />} {t('route.now.add')}
        </button>
      </form>
      {session.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {session.slice(0, 6).map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
              <CalendarClock className="w-4 h-4 text-slate-400 dark:text-zinc-500 shrink-0" />
              <span className="flex-1 min-w-0 text-slate-800 dark:text-zinc-100 truncate">{x.title}</span>
              <span className="text-xs text-slate-500 dark:text-zinc-400 shrink-0">{formatDate(x.dueDate, lang, { day: 'numeric', month: 'short' })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** The applicant's notebook for the whole route (saved with the planner, on every device). */
const Notebook: React.FC<RouteActions> = ({ route, setNote }) => {
  const { t } = useI18n();
  const [text, setText] = useState(route.notes?.general || '');
  const saved = (route.notes?.general || '') === text;
  return (
    <section className="ar-card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <NotebookPen className="w-4 h-4 text-slate-500 dark:text-zinc-400" /> {t('route.notes.title')}
        </h2>
        <span className="text-xs text-slate-500 dark:text-zinc-400" aria-live="polite">
          {saved ? (text ? t('route.notes.saved') : '') : t('route.notes.unsaved')}
        </span>
      </div>
      <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.notes.text')}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} onBlur={() => !saved && setNote('general', text)} rows={4} placeholder={t('route.notes.placeholder')} className="ar-input mt-3 !h-auto py-3 leading-relaxed" />
    </section>
  );
};

export const PathTab: React.FC<RouteActions> = (props) => {
  const { view, profile, route, docs, tasks, decide, openTab, navigate, addUniversity, openAddUniversity, createTasks } = props;
  const { t, lang } = useI18n();
  const plannedExams = useMemo(() => new Set(tasks.tasks.filter((x) => x.source === 'route_prep').map((x) => x.category)), [tasks.tasks]);
  const stageIndex = (id: StageId) => view.stages.findIndex((s) => s.id === id);
  const currentStage = view.stages.find((s) => s.status === 'current');
  const category = STEP_CATEGORY[view.step];
  const tierOrder: FitTier[] = ['Safety', 'Target', 'Dream'];
  const untSubjects = Array.from(new Set((profile.targetMajors || []).map((m) => UNT_SUBJECTS[m])));
  const nextDate = view.list.items.filter((it) => it.daysLeft !== null && it.daysLeft >= 0).sort((a, b) => (a.daysLeft as number) - (b.daysLeft as number))[0];
  const applications = view.list.items.map((it) => ({ it, app: applicationOf(route, it.uni.id) }));

  const stageBody = (id: StageId): React.ReactNode => {
    switch (id) {
      case 'decide':
        return (
          <div className="space-y-3">
            {!view.confirmed && (
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
                <p className="text-sm text-slate-800 dark:text-zinc-100">
                  {t(view.stale ? 'route.decide.stale' : 'route.decide.suggest')} <strong className="font-semibold">{t(`route.step.${view.recommendation.step}`)}</strong>
                </p>
                <ul className="mt-2 space-y-1">
                  {view.recommendation.reasons.map((r) => (
                    <li key={r.key} className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed flex gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--signal-ink)] shrink-0 mt-0.5" /> {t(r.key, r.vars)}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button type="button" onClick={() => decide('step', view.recommendation.step)} className="ar-btn ar-btn-primary ar-btn-sm">
                    <Check className="w-3.5 h-3.5" /> {t('route.decide.confirm')}
                  </button>
                  <button type="button" onClick={() => openTab('decisions', 'step')} className="ar-btn ar-btn-secondary ar-btn-sm">
                    {t('route.decide.other')}
                  </button>
                </div>
              </div>
            )}
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3">
              {(['step', 'where', 'funding', 'major'] as const).map((d) => (
                <div key={d} className="min-w-0">
                  <dt className="ar-micro text-slate-500 dark:text-zinc-400">{t(`route.decision.${d}`)}</dt>
                  <dd className="flex items-baseline justify-between gap-2 mt-1">
                    <span className="text-sm font-medium text-slate-900 dark:text-white leading-snug min-w-0">{decisionLabel(d, decisionValue(d, profile, route), t)}</span>
                    <button type="button" onClick={() => openTab('decisions', d)} className="ar-link text-xs shrink-0 min-h-8">
                      {t('common.edit')}
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        );
      case 'exams':
        return (
          <div className="space-y-4">
            {view.exams.length ? (
              <ul className="space-y-2.5">
                {view.exams.map((exam) => (
                  <ExamCard key={exam.id} exam={exam} onCreatePlan={createTasks} planned={exam.category !== 'other' && plannedExams.has(exam.category)} onOpenPractice={() => openTab('practice')} />
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('route.stage.exams.none')}</p>
            )}
            {view.exams.some((e) => e.id === 'unt') && untSubjects.length > 0 && (
              <div className="rounded-xl border border-[var(--line)] p-4">
                <Sub>{t('route.unt.title')}</Sub>
                <ul className="mt-2 space-y-1 text-sm text-slate-700 dark:text-zinc-200">
                  <li>{t('route.unt.mandatory')}</li>
                  {untSubjects.map((key) => (
                    <li key={key}>{t(key)}</li>
                  ))}
                </ul>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2">{t('route.unt.check')}</p>
              </div>
            )}
            <div>
              <Sub className="mb-2">{t('route.decides.title')}</Sub>
              <DecidesList kinds={view.kinds} />
            </div>
          </div>
        );
      case 'list':
        return (
          <div className="space-y-4">
            {view.list.items.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tierOrder.map((tier) => (
                  <span key={tier} className="inline-flex items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-1.5">
                    <TierBadge tier={tier} />
                    <span className="font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">{view.list.counts[tier]}</span>
                  </span>
                ))}
              </div>
            )}
            <ul className="space-y-1.5">
              {view.list.advice.map((a) => (
                <li key={a.key} className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed flex gap-2">
                  {a.key === 'route.list.advice.balanced' ? <Check className="w-4 h-4 text-[var(--tier-safety)] shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />}
                  {t(a.key, a.vars)}
                </li>
              ))}
            </ul>
            {view.list.misfits.length > 0 && (
              <ul className="space-y-1">
                {view.list.misfits.map((m) => (
                  <li key={m.uni.id} className="text-xs text-slate-600 dark:text-zinc-300">
                    <strong className="font-semibold">{m.uni.shortName}</strong> — {[!m.where && t('route.misfit.where'), !m.budget && t('route.misfit.budget'), !m.level && t('route.misfit.level')].filter(Boolean).join(', ')}
                  </li>
                ))}
              </ul>
            )}
            {view.list.suggestions.length > 0 && (
              <div>
                <Sub className="mb-2">{t('route.list.suggest')}</Sub>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {view.list.suggestions.map((s) => (
                    <li key={s.uni.id} className="flex items-center gap-3 rounded-xl border border-[var(--line)] p-3">
                      <UniversityCrest uni={s.uni} size={36} rounded="rounded-lg" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{s.uni.shortName}</span>
                        <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate">
                          {s.uni.flag} {s.uni.city} · {t(`route.list.why.${s.why}`)} · ≈{s.probability}%
                        </span>
                      </span>
                      <button type="button" onClick={() => addUniversity(s.uni.id)} aria-label={t('route.list.add', { name: s.uni.shortName })} title={t('route.list.add', { name: s.uni.shortName })} className="ar-btn ar-btn-icon shrink-0">
                        <Plus className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {view.list.items.length > 0 && (
              <div className="rounded-xl border border-[var(--line)] p-4">
                <Sub>{t('route.decision.primary')}</Sub>
                {view.primary.primary ? (
                  <p className="text-sm text-slate-900 dark:text-white mt-1.5">
                    <strong className="font-semibold">{view.primary.primary.uni.shortName}</strong>
                    {view.primary.backups.length > 0 && <span className="text-slate-500 dark:text-zinc-400"> · {t('route.primary.backups', { list: view.primary.backups.map((b) => b.uni.shortName).join(', ') })}</span>}
                  </p>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1.5">
                    {view.primary.suggestedPrimary ? t('route.primary.suggest', { name: view.primary.suggestedPrimary.uni.shortName }) : t('route.primary.none')}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mt-3">
                  {!view.primary.primary && view.primary.suggestedPrimary && (
                    <button type="button" onClick={() => decide('primary', view.primary.suggestedPrimary!.uni.id)} className="ar-btn ar-btn-primary ar-btn-sm">
                      <Check className="w-3.5 h-3.5" /> {t('route.primary.accept')}
                    </button>
                  )}
                  <button type="button" onClick={() => openTab('decisions', 'primary')} className="ar-btn ar-btn-secondary ar-btn-sm">
                    {t(view.primary.primary ? 'route.primary.change' : 'route.primary.choose')}
                  </button>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={openAddUniversity} className="ar-btn ar-btn-secondary ar-btn-sm">
                <Plus className="w-3.5 h-3.5" /> {t('uni.add.title')}
              </button>
              <button type="button" onClick={() => navigate({ section: 'universities', sub: 'pick' })} className="ar-btn ar-btn-quiet ar-btn-sm">
                <GraduationCap className="w-3.5 h-3.5" /> {t('route.list.open')}
              </button>
            </div>
          </div>
        );
      case 'documents':
        return (
          <div className="space-y-3">
            {docs && docs.required > 0 ? (
              <p className="text-sm text-slate-700 dark:text-zinc-200">{t('route.docs.progress', { done: docs.uploadedRequired, total: docs.required })}</p>
            ) : (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('route.docs.none')}</p>
            )}
            <div className="rounded-xl border border-[var(--line)] p-4">
              <Sub>{t('route.docs.how.title')}</Sub>
              <p className="text-sm text-slate-700 dark:text-zinc-200 mt-1.5 leading-relaxed">{t(category === 'university' && (profile.targetRegions || []).includes('kazakhstan') ? 'route.docs.how.kz' : 'route.docs.how.other')}</p>
              <button type="button" onClick={() => openTab('check', 'submission')} className="ar-link text-xs mt-2 min-h-8">
                {t('route.docs.how.check')} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      case 'apply':
        return (
          <div className="space-y-3">
            {applications.length ? (
              <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {applications.map(({ it, app }) => (
                  <li key={it.uni.id} className="flex items-center gap-3 py-2.5">
                    <UniversityCrest uni={it.uni} size={28} rounded="rounded-md" />
                    <span className="flex-1 min-w-0 text-sm font-medium text-slate-900 dark:text-white truncate">{it.uni.shortName}</span>
                    <span className="text-xs text-slate-500 dark:text-zinc-400 shrink-0 hidden sm:inline">{it.deadline ? daysText(t, it.daysLeft) : t('dl.days.none')}</span>
                    <span className={`ar-badge shrink-0 ${['accepted', 'enrolled'].includes(app.status) ? 'ar-badge-green' : app.status === 'rejected' ? 'ar-badge-rose' : ['submitted', 'verified', 'exam', 'waiting', 'waitlist'].includes(app.status) ? 'ar-badge-blue' : ''}`}>{t(`route.app.status.${app.status}`)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('route.apply.empty')}</p>
            )}
            {nextDate && <p className="text-xs text-slate-500 dark:text-zinc-400">{t('route.apply.next', { name: nextDate.uni.shortName, date: formatDate(nextDate.deadline, lang), days: daysText(t, nextDate.daysLeft) })}</p>}
          </div>
        );
      case 'results':
        return (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed">{t(`route.results.text.${category}`)}</p>
            <div className="rounded-xl border border-[var(--line)] p-4">
              <Sub className="inline-flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" /> {t('route.planB.title')}
              </Sub>
              <ul className="mt-2 space-y-1.5">
                {view.planB.map((b) => (
                  <li key={b.key} className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed flex gap-2">
                    <span aria-hidden className="mt-2 w-1.5 h-1.5 rotate-45 border border-[var(--signal)] shrink-0" />
                    {t(b.key, b.vars)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      case 'after':
        return (
          <ul className="space-y-1.5">
            {[1, 2, 3, 4].map((n) => (
              <li key={n} className="text-sm text-slate-700 dark:text-zinc-200 leading-relaxed flex gap-2">
                <span className="font-mono text-xs text-slate-400 dark:text-zinc-500 mt-0.5 w-4 shrink-0">{n}</span>
                {t(`route.after.${(profile.targetRegions || []).some((r) => r !== 'kazakhstan') && category === 'university' ? 'abroad' : 'local'}.${n}`)}
              </li>
            ))}
          </ul>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* You are here → the next stage, in one sentence and one button */}
      <section className="ar-callout p-5 pl-6 sm:p-7 sm:pl-8">
        <p className="ar-kicker">{t('route.here.kicker')}</p>
        <h2 className="text-[1.375rem] sm:text-[1.625rem] leading-[1.18] font-semibold text-slate-950 dark:text-white mt-2.5 [text-wrap:balance]">
          {currentStage ? t(`route.stage.${currentStage.id}.next`) : t('route.here.done')}
        </h2>
        <p className="text-sm text-slate-600 dark:text-zinc-300 mt-2 leading-relaxed max-w-2xl">{currentStage ? t(`route.stage.${currentStage.id}.why.${category}`) : t('route.here.doneText')}</p>
        {currentStage && (
          <button
            type="button"
            onClick={() => document.getElementById(`stage-${currentStage.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="ar-btn ar-btn-primary ar-btn-lg mt-6 group"
          >
            {t('route.here.go')} <ArrowRight className="transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </section>

      {/* The route in years */}
      <section className="ar-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('route.traj.title')}</h2>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('route.traj.text')}</p>
        <ol className="relative mt-5 grid grid-cols-1 sm:grid-flow-col sm:auto-cols-fr sm:gap-3">
          <span aria-hidden className="absolute left-[9px] top-3 bottom-3 border-l border-dashed border-[var(--line-strong)] sm:left-0 sm:right-[8%] sm:bottom-auto sm:top-[9px] sm:border-l-0 sm:border-t" />
          {view.trajectory.map((m, i) => (
            <li key={m.key} className="relative flex sm:flex-col items-start gap-3 py-2 sm:py-0">
              <StageMark status={i === 0 ? 'current' : 'upcoming'} />
              <span className="min-w-0">
                <span className={`block text-sm leading-snug ${i === 0 ? 'font-semibold text-slate-950 dark:text-white' : 'text-slate-700 dark:text-zinc-200'}`}>{t(m.key, m.vars)}</span>
                {i === 0 && <span className="block text-xs text-[var(--signal-ink)] font-medium mt-0.5">{t('route.traj.youAreHere')}</span>}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <NowBlock {...props} />

      {/* Stages */}
      <section aria-label={t('route.stages')} className="relative">
        <ol className="space-y-3">
          {view.stages.map((stage, i) => {
            const action = STAGE_ACTION[stage.id];
            const next = view.stages[i + 1];
            return (
              <li key={stage.id} id={`stage-${stage.id}`} className={`ar-card p-5 sm:p-6 scroll-mt-24 ${stage.status === 'current' ? 'ring-1 ring-[var(--signal)]' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className="mt-0.5">
                    <StageMark status={stage.status} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono text-xs text-slate-400 dark:text-zinc-500 mr-2 tabular-nums">{String(stageIndex(stage.id) + 1).padStart(2, '0')}</span>
                        {t(`route.stage.${stage.id}`)}
                      </h3>
                      <span className={`text-xs ${stage.status === 'current' ? 'text-[var(--signal-ink)] font-medium' : 'text-slate-500 dark:text-zinc-400'}`}>
                        {t(`home.status.${stage.status === 'upcoming' ? 'todo' : stage.status}`)}
                        {stage.progress ? ` · ${stage.progress[0]}/${stage.progress[1]}` : ''}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t(`route.stage.${stage.id}.why.${category}`)}</p>
                    <div className="mt-4">{stageBody(stage.id)}</div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-[var(--line)]">
                      {action ? (
                        <button type="button" onClick={() => (stage.id === 'documents' ? navigate({ section: 'documents' }) : openTab('applications'))} className="ar-btn ar-btn-secondary ar-btn-sm">
                          <action.icon className="w-3.5 h-3.5" /> {t(action.key)}
                        </button>
                      ) : stage.id === 'exams' ? (
                        <button type="button" onClick={() => navigate({ section: 'tasks' })} className="ar-btn ar-btn-quiet ar-btn-sm">
                          <ListChecks className="w-3.5 h-3.5" /> {t('route.stage.exams.tasks')}
                        </button>
                      ) : stage.id === 'results' ? (
                        <button type="button" onClick={() => navigate({ section: 'deadlines' })} className="ar-btn ar-btn-quiet ar-btn-sm">
                          <CalendarClock className="w-3.5 h-3.5" /> {t('route.stage.results.dates')}
                        </button>
                      ) : stage.id === 'decide' ? (
                        <button type="button" onClick={() => navigate({ section: 'profile' })} className="ar-btn ar-btn-quiet ar-btn-sm">
                          <PenLine className="w-3.5 h-3.5" /> {t('route.stage.decide.profile')}
                        </button>
                      ) : (
                        <span />
                      )}
                      {next && (
                        <span className="text-xs text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
                          {t('route.thenNext')} <ArrowRight className="w-3 h-3" /> <span className="font-medium text-slate-700 dark:text-zinc-200">{t(`route.stage.${next.id}`)}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <Notebook {...props} />
    </div>
  );
};
