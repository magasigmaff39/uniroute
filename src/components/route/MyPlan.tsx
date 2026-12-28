// «Мой план»: the applicant's own steps on top of the computed route. The route can propose the steps
// («Построить за меня»), a book of the library can add its preparation plan, and the applicant writes their
// own — then renames, reorders, dates, ticks and deletes any of them. Saved with the planner on every device.
import { uniShort } from '../../utils/uniName';
import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { RouteCustomStep, RouteStageId } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { formatDate } from '../planner/ui';
import { LIST_TARGET, STEP_CATEGORY } from '../../utils/route';
import type { RouteActions } from './RouteSection';

const STAGES: RouteStageId[] = ['decide', 'exams', 'list', 'documents', 'apply', 'results', 'after'];
const MAX_STEPS = 120;
const uid = () => `cs_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Proposal = Pick<RouteCustomStep, 'stage' | 'title' | 'date'> & { ref: string };

export const MyPlan: React.FC<RouteActions> = ({ view, profile, route, docs, setCustomSteps }) => {
  const { t, lang } = useI18n();
  const { notify } = useToast();
  const steps = useMemo(() => route.customSteps || [], [route.customSteps]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [stage, setStage] = useState<RouteStageId>(view.current || 'decide');
  const [date, setDate] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: '', stage: 'decide' as RouteStageId, date: '' });

  const done = steps.filter((s) => s.done).length;
  const hasAuto = steps.some((s) => s.source === 'auto');

  /** What the route would put into the plan today, from the profile and the current list. */
  const proposals = useMemo<Proposal[]>(() => {
    const out: Proposal[] = [];
    const category = STEP_CATEGORY[view.step];
    if (!view.confirmed) out.push({ ref: 'auto:confirm', stage: 'decide', title: t('route.plan.auto.confirm', { step: t(`route.step.${view.step}`) }) });
    if (!(profile.targetMajors || []).length) out.push({ ref: 'auto:major', stage: 'decide', title: t('route.plan.auto.major') });
    for (const exam of view.exams) {
      if (exam.status === 'done' || exam.level === 'later') continue;
      const name = t(`route.exam.${exam.id}`);
      out.push({ ref: `auto:exam:${exam.id}`, stage: 'exams', title: exam.target ? t('route.plan.auto.examTarget', { exam: name, target: exam.target }) : t('route.plan.auto.exam', { exam: name }) });
    }
    const want = LIST_TARGET[category];
    if (view.list.items.length < want) out.push({ ref: 'auto:list', stage: 'list', title: t('route.plan.auto.list', { n: want }) });
    if (view.list.items.length > 0 && !view.primary.primary) out.push({ ref: 'auto:primary', stage: 'list', title: t('route.plan.auto.primary') });
    if (docs && docs.required > docs.uploadedRequired) out.push({ ref: 'auto:docs', stage: 'documents', title: t('route.plan.auto.docs', { n: docs.required - docs.uploadedRequired }) });
    else if (!docs) out.push({ ref: 'auto:docs', stage: 'documents', title: t('route.plan.auto.docsAll') });
    for (const it of view.list.items.slice(0, 6)) {
      out.push({ ref: `auto:apply:${it.uni.id}`, stage: 'apply', title: t('route.plan.auto.apply', { name: uniShort(it.uni) }), ...(it.deadline && it.daysLeft !== null && it.daysLeft >= 0 ? { date: it.deadline.slice(0, 10) } : {}) });
    }
    out.push({ ref: 'auto:planB', stage: 'results', title: t('route.plan.auto.planB') });
    out.push({ ref: 'auto:after', stage: 'after', title: t('route.plan.auto.after') });
    return out;
  }, [view, profile.targetMajors, docs, t]);

  const build = () => {
    const known = new Set(steps.map((s) => s.ref).filter(Boolean));
    const fresh = proposals.filter((p) => !known.has(p.ref));
    if (!fresh.length) {
      notify(t('route.plan.upToDate'), 'info');
      return;
    }
    setCustomSteps((list) => [...list, ...fresh.map((p) => ({ id: uid(), stage: p.stage, title: p.title, ...(p.date ? { date: p.date } : {}), done: false, source: 'auto' as const, ref: p.ref }))].slice(0, MAX_STEPS));
    notify(t('route.plan.built', { n: fresh.length }), 'success');
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const text = title.trim();
    if (!text) return;
    setCustomSteps((list) => [...list, { id: uid(), stage, title: text.slice(0, 200), ...(date ? { date } : {}), done: false, source: 'own' as const }].slice(0, MAX_STEPS));
    setTitle('');
    setDate('');
  };

  const patch = (id: string, change: Partial<RouteCustomStep>) => setCustomSteps((list) => list.map((s) => (s.id === id ? { ...s, ...change } : s)));
  const remove = (id: string) => setCustomSteps((list) => list.filter((s) => s.id !== id));
  /** Moves a step among the steps of its own stage. */
  const move = (id: string, delta: -1 | 1) =>
    setCustomSteps((list) => {
      const from = list.findIndex((s) => s.id === id);
      if (from < 0) return list;
      let to = from + delta;
      while (to >= 0 && to < list.length && list[to].stage !== list[from].stage) to += delta;
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });

  const startEdit = (s: RouteCustomStep) => {
    setEditId(s.id);
    setDraft({ title: s.title, stage: s.stage, date: s.date || '' });
  };
  const saveEdit = () => {
    const text = draft.title.trim();
    if (editId && text) {
      setCustomSteps((list) =>
        list.map((s) => {
          if (s.id !== editId) return s;
          const { date: _old, ...rest } = s;
          void _old;
          return { ...rest, title: text.slice(0, 200), stage: draft.stage, ...(draft.date ? { date: draft.date } : {}) };
        }),
      );
    }
    setEditId(null);
  };

  const groups = STAGES.map((id) => ({ id, items: steps.filter((s) => s.stage === id) })).filter((g) => g.items.length > 0);
  const stageSelect = (value: RouteStageId, onChange: (v: RouteStageId) => void, id?: string) => (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value as RouteStageId)} className="ar-input mt-1.5">
      {STAGES.map((s) => (
        <option key={s} value={s}>
          {t(`route.stage.${s}`)}
        </option>
      ))}
    </select>
  );

  return (
    <section className="ar-card p-5 sm:p-6" aria-labelledby="my-plan-title">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 max-w-2xl">
          <h2 id="my-plan-title" className="text-base font-semibold text-slate-900 dark:text-white">
            {t('route.plan.title')}
            {steps.length > 0 && <span className="ml-2 font-mono text-xs font-medium tabular-nums text-slate-500 dark:text-zinc-400">{t('route.plan.progress', { done, total: steps.length })}</span>}
          </h2>
          <p className="text-sm text-slate-600 dark:text-zinc-300 mt-1.5 leading-relaxed">{t('route.plan.text')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={build} className="ar-btn ar-btn-primary ar-btn-sm">
            <Sparkles className="w-3.5 h-3.5" /> {t(steps.length ? 'route.plan.rebuild' : 'route.plan.build')}
          </button>
          <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className="ar-btn ar-btn-secondary ar-btn-sm">
            <Plus className="w-3.5 h-3.5" /> {t('route.plan.add')}
          </button>
        </div>
      </div>

      {steps.length > 0 && (
        <div className="mt-4 h-1 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-label={t('route.plan.title')}>
          <div className="h-full rounded-full bg-[var(--brand)] transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
      )}

      {adding && (
        <form onSubmit={add} className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] gap-2 items-end rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
          <label className="min-w-0 sm:col-span-2 xl:col-span-1">
            <span className="ar-label">{t('route.plan.f.title')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={t('route.plan.f.titlePh')} className="ar-input mt-1.5" autoFocus />
          </label>
          <label>
            <span className="ar-label">{t('route.plan.f.stage')}</span>
            {stageSelect(stage, setStage)}
          </label>
          <label>
            <span className="ar-label">{t('route.plan.f.date')}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ar-input mt-1.5" />
          </label>
          <button type="submit" disabled={!title.trim()} className="ar-btn ar-btn-primary !min-h-11">
            <Plus className="w-4 h-4" /> {t('common.add')}
          </button>
        </form>
      )}

      {groups.length === 0 ? (
        <p className="ar-callout mt-4 text-sm">{t('route.plan.empty')}</p>
      ) : (
        <div className="mt-5 space-y-5">
          {groups.map((g) => (
            <div key={g.id}>
              <p className="ar-micro text-slate-500 dark:text-zinc-400">
                <span className="font-mono tabular-nums mr-2">{String(STAGES.indexOf(g.id) + 1).padStart(2, '0')}</span>
                {t(`route.stage.${g.id}`)}
              </p>
              <ul className="mt-2 divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {g.items.map((s, i) =>
                  editId === s.id ? (
                    <li key={s.id} className="py-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_11rem_10rem_auto] gap-2 items-end">
                      <label className="min-w-0 sm:col-span-2 xl:col-span-1">
                        <span className="ar-label">{t('route.plan.f.title')}</span>
                        <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={200} className="ar-input mt-1.5" autoFocus onKeyDown={(e) => e.key === 'Enter' && saveEdit()} />
                      </label>
                      <label>
                        <span className="ar-label">{t('route.plan.f.stage')}</span>
                        {stageSelect(draft.stage, (v) => setDraft({ ...draft, stage: v }))}
                      </label>
                      <label>
                        <span className="ar-label">{t('route.plan.f.date')}</span>
                        <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="ar-input mt-1.5" />
                      </label>
                      <span className="flex gap-1.5">
                        <button type="button" onClick={saveEdit} disabled={!draft.title.trim()} className="ar-btn ar-btn-primary !min-h-11">
                          <Check className="w-4 h-4" /> {t('common.save')}
                        </button>
                        <button type="button" onClick={() => setEditId(null)} className="ar-btn ar-btn-icon" aria-label={t('common.cancel')} title={t('common.cancel')}>
                          <X className="w-4 h-4" />
                        </button>
                      </span>
                    </li>
                  ) : (
                    <li key={s.id} className="flex items-start gap-3 py-2.5">
                      <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer min-h-8">
                        <input type="checkbox" checked={s.done} onChange={(e) => patch(s.id, { done: e.target.checked })} className="mt-1 w-4 h-4 shrink-0 accent-[var(--brand)]" />
                        <span className="min-w-0">
                          <span className={`block text-sm leading-snug ${s.done ? 'line-through text-slate-400 dark:text-zinc-500' : 'text-slate-900 dark:text-white'}`}>{s.title}</span>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-slate-500 dark:text-zinc-400">
                            {s.source !== 'own' && <span className={`ar-badge ${s.source === 'book' ? 'ar-badge-blue' : 'ar-badge-signal'}`}>{t(`route.plan.source.${s.source}`)}</span>}
                            {s.date && <span>{formatDate(s.date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
                          </span>
                        </span>
                      </label>
                      <span className="flex shrink-0">
                        <button type="button" onClick={() => move(s.id, -1)} disabled={i === 0} className="ar-btn ar-btn-icon w-8 h-8 disabled:opacity-30" aria-label={t('route.plan.up')} title={t('route.plan.up')}>
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => move(s.id, 1)} disabled={i === g.items.length - 1} className="ar-btn ar-btn-icon w-8 h-8 disabled:opacity-30" aria-label={t('route.plan.down')} title={t('route.plan.down')}>
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => startEdit(s)} className="ar-btn ar-btn-icon w-8 h-8" aria-label={t('common.edit')} title={t('common.edit')}>
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => remove(s.id)} className="ar-btn ar-btn-icon w-8 h-8" aria-label={t('common.delete')} title={t('common.delete')}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
          {hasAuto && (
            <button type="button" onClick={() => setCustomSteps((list) => list.filter((s) => s.source !== 'auto' || s.done))} className="ar-link text-xs min-h-8">
              {t('route.plan.clearAuto')}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
