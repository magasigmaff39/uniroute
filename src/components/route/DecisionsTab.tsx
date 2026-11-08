// «Решения»: every decision of the route with why it stands, what it means and what comes after it. A new
// choice first shows what it would change; only a confirmed change is applied and kept in the history.
import React, { useEffect, useMemo, useState } from 'react';
import { Check, History, RotateCcw, Sparkles, X } from 'lucide-react';
import type { BudgetTier, IntendedMajor, RouteDecisionId, TargetRegion } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UniversityCrest } from '../ui/UniversityCrest';
import { TierBadge } from '../radar/parts';
import { daysText, formatDate } from '../planner/ui';
import { DiffView, Sub } from './parts';
import { costText, decisionLabel } from './labels';
import { COUNTRIES_BY_REGION, STEP_OPTIONS, UNT_SUBJECTS, activeCountries, costRange, decisionValue, parseWhere, previewDecision, whereMode, type WhereMode } from '../../utils/route';
import type { RouteActions } from './RouteSection';

const MAJORS: IntendedMajor[] = ['cs_ai', 'software_eng', 'data_science', 'robotics', 'engineering', 'business_finance', 'economics', 'medicine_bio', 'international_law', 'media_design', 'natural_sciences', 'humanities', 'education', 'linguistics'];
const BUDGETS: BudgetTier[] = ['grant_only', 'up_to_5k', 'up_to_15k', 'above_25k'];
const ABROAD_REGIONS = ['asia', 'europe', 'usa_canada'] as const;
/** Test policies with a dictionary label (school records keep a free-text description instead). */
const POLICIES = ['required', 'optional', 'blind', 'unt', 'internal_exam', 'mixed'];

const Card: React.FC<{ id: string; title: string; value: string; badge?: React.ReactNode; children: React.ReactNode }> = ({ id, title, value, badge, children }) => (
  <section id={`decision-${id}`} className="ar-card p-5 sm:p-6 scroll-mt-24">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="ar-micro text-slate-500 dark:text-zinc-400">{title}</p>
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white mt-1 leading-snug [text-wrap:balance]">{value}</h2>
      </div>
      {badge}
    </div>
    <div className="mt-4 space-y-4">{children}</div>
  </section>
);

/** Why — what it means — what comes next: three short columns under every decision. */
const Explain: React.FC<{ why: React.ReactNode; means: React.ReactNode; next: React.ReactNode }> = ({ why, means, next }) => {
  const { t } = useI18n();
  return (
    <dl className="grid grid-cols-1 md:grid-cols-3 border-y border-[var(--line)] divide-y md:divide-y-0 md:divide-x divide-[var(--line)]">
      {(
        [
          ['why', why],
          ['means', means],
          ['next', next],
        ] as const
      ).map(([key, body]) => (
        <div key={key} className="py-3 md:px-4 md:first:pl-0 md:last:pr-0 min-w-0">
          <dt className="ar-micro text-slate-500 dark:text-zinc-400">{t(`route.explain.${key}`)}</dt>
          <dd className="text-sm text-slate-700 dark:text-zinc-200 mt-1.5 leading-relaxed">{body}</dd>
        </div>
      ))}
    </dl>
  );
};

export const DecisionsTab: React.FC<RouteActions> = (props) => {
  const { view, profile, route, docs, decide, setBackups, focus } = props;
  const { t, tx, lang } = useI18n();
  const [editing, setEditing] = useState<RouteDecisionId | null>(null);
  const [draft, setDraft] = useState<string>('');

  // Opened from the route with a decision in focus: scroll to it and open its choice.
  useEffect(() => {
    if (!focus || !['step', 'where', 'funding', 'major', 'primary'].includes(focus)) return;
    const id = window.setTimeout(() => {
      document.getElementById(`decision-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      startEdit(focus as RouteDecisionId);
    }, 80);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const startEdit = (d: RouteDecisionId) => {
    setEditing(d);
    setDraft(decisionValue(d, profile, route));
  };
  const cancel = () => {
    setEditing(null);
    setDraft('');
  };
  const current = (d: RouteDecisionId) => decisionValue(d, profile, route);
  const preview = useMemo(() => (editing && draft && draft !== current(editing) ? previewDecision({ profile, route, docs }, editing, draft) : null), [editing, draft, profile, route, docs]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirm = () => {
    if (!editing || !draft) return;
    decide(editing, draft);
    cancel();
  };

  /** The «change» area of a decision: options, then «what changes» and the confirmation. */
  // A render helper, not a component: a component declared here would remount on every keystroke.
  const change = (d: RouteDecisionId, children: React.ReactNode) =>
    editing === d ? (
      <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-4 space-y-4 animate-fadeIn">
        {children}
        {preview && (
          <div className="rounded-lg bg-[var(--surface-raised)] border border-[var(--line)] p-4">
            <Sub className="mb-2.5">{t('route.diff.title')}</Sub>
            <DiffView diff={preview.diff} />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={confirm} disabled={!preview} className="ar-btn ar-btn-primary ar-btn-sm">
            <Check className="w-3.5 h-3.5" /> {t('route.change.confirm')}
          </button>
          <button type="button" onClick={cancel} className="ar-btn ar-btn-quiet ar-btn-sm">
            <X className="w-3.5 h-3.5" /> {t('common.cancel')}
          </button>
        </div>
      </div>
    ) : (
      <button type="button" onClick={() => startEdit(d)} className="ar-btn ar-btn-secondary ar-btn-sm">
        {t('route.change.cta')}
      </button>
    );

  // --- step
  const recommended = view.recommendation.step;
  const stepBadge = view.confirmed ? <span className="ar-badge ar-badge-green">{t('route.badge.confirmed')}</span> : <span className="ar-badge ar-badge-signal">{t('route.badge.suggested')}</span>;

  // --- where
  const { mode, countries: draftCountries } = parseWhere(editing === 'where' ? draft : current('where'));
  const setWhere = (m: WhereMode, list: string[]) => setDraft(`${m}${m !== 'kz' && list.length ? `:${list.join(',')}` : ''}`);
  const countries = activeCountries(profile, route);

  // --- funding / majors
  const cost = costRange(profile, view);
  const draftMajors = (editing === 'major' ? draft : current('major')).split(',').filter(Boolean) as IntendedMajor[];
  const untSubjects = Array.from(new Set((profile.targetMajors || []).map((m) => UNT_SUBJECTS[m])));
  const kz = (profile.targetRegions || []).includes('kazakhstan');

  // --- primary
  const primaryDraft = editing === 'primary' ? draft : route.primaryId || '';
  const primaryItem = view.list.items.find((it) => it.uni.id === primaryDraft) || null;
  const backupIds = route.backupIds || [];

  const history = route.history || [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-3xl leading-relaxed">{t('route.decisions.lead')}</p>

      {/* Next step */}
      <Card id="step" title={t('route.decision.step')} value={t(`route.step.${view.step}`)} badge={stepBadge}>
        <Explain
          why={
            view.step === recommended ? (
              <ul className="space-y-1">
                {view.recommendation.reasons.map((r) => (
                  <li key={r.key}>{t(r.key, r.vars)}</li>
                ))}
              </ul>
            ) : (
              <>
                {t('route.why.own')} {t('route.why.ownAlt', { step: t(`route.step.${recommended}`) })}
              </>
            )
          }
          means={t(`route.step.${view.step}.means`)}
          next={view.trajectory
            .slice(1, 3)
            .map((m) => t(m.key, m.vars))
            .join(' → ')}
        />
        {change('step', (
          <>
          <div role="radiogroup" aria-label={t('route.decision.step')} className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {STEP_OPTIONS[view.stage].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={draft === s} onClick={() => setDraft(s)} className={`text-left rounded-xl border p-4 transition-colors ${draft === s ? 'border-[var(--ink-strong)] bg-[var(--surface-raised)]' : 'border-[var(--line)] bg-[var(--surface-raised)] hover:border-[var(--line-strong)]'}`}>
                <span className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{t(`route.step.${s}`)}</span>
                  {draft === s ? <Check className="w-4 h-4 text-[var(--ink-strong)] shrink-0" /> : s === recommended ? <Sparkles className="w-4 h-4 text-[var(--signal-ink)] shrink-0" /> : null}
                </span>
                <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t(`route.step.${s}.hint`)}</span>
                <span className="block font-mono text-[11px] text-slate-400 dark:text-zinc-500 mt-2">{t(`route.step.${s}.time`)}</span>
                {s === recommended && <span className="ar-badge ar-badge-signal mt-2">{t('route.badge.suggested')}</span>}
              </button>
            ))}
          </div>
        </>
        ))}
      </Card>

      {/* Where */}
      <Card id="where" title={t('route.decision.where')} value={decisionLabel('where', current('where'), t)}>
        <Explain
          why={t(`route.where.${whereMode(profile)}.why`)}
          means={
            <>
              {view.kinds.map((k) => t(`route.kind.${k}`)).join(', ')}. {view.exams.filter((e) => e.level === 'required').length ? t('route.where.exams', { list: view.exams.filter((e) => e.level === 'required').map((e) => t(`route.exam.${e.id}`)).join(', ') }) : ''}
            </>
          }
          next={t('route.where.next')}
        />
        {change('where', (
          <>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('route.decision.where')}>
            {(['kz', 'abroad', 'both'] as WhereMode[]).map((m) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setWhere(m, m === 'kz' ? [] : draftCountries.length ? draftCountries : countries)} className="ar-chip min-h-10">
                {t(`route.where.${m}`)}
              </button>
            ))}
          </div>
          {mode !== 'kz' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-zinc-400">{t('route.where.countriesHint')}</p>
              {ABROAD_REGIONS.map((region) => (
                <div key={region}>
                  <Sub className="mb-1.5">{t(`region.${region as TargetRegion}`)}</Sub>
                  <div className="flex flex-wrap gap-1.5">
                    {COUNTRIES_BY_REGION[region].map((c) => (
                      <button key={c} type="button" aria-pressed={draftCountries.includes(c)} onClick={() => setWhere(mode, draftCountries.includes(c) ? draftCountries.filter((x) => x !== c) : [...draftCountries, c])} className="ar-chip">
                        {t(c)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
        ))}
      </Card>

      {/* Funding */}
      <Card id="funding" title={t('route.decision.funding')} value={t(`quick.budget.${profile.budgetTier}`)}>
        <Explain why={t(`quick.budget.${profile.budgetTier}.hint`)} means={t(`route.funding.${profile.budgetTier}.means`)} next={cost ? t('route.funding.cost', { cost: costText(cost, t, lang) }) : t('route.funding.noCost')} />
        {change('funding', (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label={t('route.decision.funding')}>
            {BUDGETS.map((b) => (
              <button key={b} type="button" role="radio" aria-checked={draft === b} onClick={() => setDraft(b)} className={`text-left rounded-xl border p-3.5 transition-colors ${draft === b ? 'border-[var(--ink-strong)] bg-[var(--surface-raised)]' : 'border-[var(--line)] bg-[var(--surface-raised)] hover:border-[var(--line-strong)]'}`}>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {t(`quick.budget.${b}`)} {draft === b && <Check className="w-4 h-4 shrink-0" />}
                </span>
                <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-1">{t(`quick.budget.${b}.hint`)}</span>
              </button>
            ))}
          </div>
        </>
        ))}
      </Card>

      {/* Major */}
      <Card id="major" title={t('route.decision.major')} value={decisionLabel('major', current('major'), t)}>
        <Explain
          why={profile.careerGoal ? t('route.major.career', { career: profile.careerGoal }) : t('route.major.why')}
          means={kz && untSubjects.length ? t('route.major.unt', { list: untSubjects.map((k) => t(k)).join('; ') }) : t('route.major.means')}
          next={t('route.major.next')}
        />
        {change('major', (
          <>
          <p className="text-xs text-slate-500 dark:text-zinc-400">{t('route.major.hint')}</p>
          <div className="flex flex-wrap gap-1.5">
            {MAJORS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={draftMajors.includes(m)}
                onClick={() => {
                  const next = draftMajors.includes(m) ? draftMajors.filter((x) => x !== m) : draftMajors.length < 3 ? [...draftMajors, m] : draftMajors;
                  if (next.length) setDraft(next.join(','));
                }}
                className="ar-chip"
              >
                {t(`quick.major.${m}`)}
              </button>
            ))}
          </div>
        </>
        ))}
      </Card>

      {/* Main university and plan B */}
      <Card id="primary" title={t('route.decision.primary')} value={view.primary.primary ? view.primary.primary.uni.name : t('route.primary.notChosen')}>
        {view.list.items.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-zinc-400">{t('route.primary.emptyList')}</p>
        ) : (
          <>
            <Explain
              why={
                view.primary.primary
                  ? view.primary.primary.known
                    ? t('route.primary.why', { n: view.primary.primary.probability })
                    : t('route.primary.whyWorld')
                  : view.primary.suggestedPrimary
                    ? t('route.primary.suggest', { name: view.primary.suggestedPrimary.uni.shortName })
                    : t('route.primary.none')
              }
              means={
                view.primary.primary ? (
                  <>
                    {view.primary.primary.deadline ? t('route.primary.deadline', { date: formatDate(view.primary.primary.deadline, lang), days: daysText(t, view.primary.primary.daysLeft) }) : t('route.primary.noDeadline')} {POLICIES.includes(view.primary.primary.uni.admissions?.testPolicy || '') ? `${t(`uni.testPolicy.${view.primary.primary.uni.admissions?.testPolicy}`)}.` : ''}
                  </>
                ) : (
                  t('route.primary.means')
                )
              }
              next={backupIds.length ? t('route.primary.backups', { list: view.primary.backups.map((b) => b.uni.shortName).join(', ') }) : t('route.primary.backupHint')}
            />
            {editing === 'primary' ? (
              <div className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface-subtle)] p-4 space-y-3 animate-fadeIn">
                <ul role="radiogroup" aria-label={t('route.decision.primary')} className="space-y-1.5">
                  {view.list.items.map((it) => (
                    <li key={it.uni.id}>
                      <button type="button" role="radio" aria-checked={primaryDraft === it.uni.id} onClick={() => setDraft(it.uni.id)} className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${primaryDraft === it.uni.id ? 'border-[var(--ink-strong)] bg-[var(--surface-raised)]' : 'border-[var(--line)] bg-[var(--surface-raised)] hover:border-[var(--line-strong)]'}`}>
                        <UniversityCrest uni={it.uni} size={32} rounded="rounded-lg" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">{it.uni.shortName}</span>
                          <span className="block text-xs text-slate-500 dark:text-zinc-400 truncate">
                            {it.uni.flag} {it.uni.city || tx(it.uni.country)} · {it.known ? `≈${it.probability}%` : t('route.world.noChance')}
                          </span>
                        </span>
                        {it.known ? <TierBadge tier={it.tier} /> : <span className="ar-badge shrink-0">{t('uni.world.badge')}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
                {primaryItem && (
                  <div className="rounded-lg bg-[var(--surface-raised)] border border-[var(--line)] p-4 text-sm text-slate-700 dark:text-zinc-200 space-y-1.5">
                    <Sub>{t('route.diff.title')}</Sub>
                    <p>{primaryItem.deadline ? t('route.primary.deadline', { date: formatDate(primaryItem.deadline, lang), days: daysText(t, primaryItem.daysLeft) }) : t('route.primary.noDeadline')}</p>
                    <p>{primaryItem.known ? t('route.primary.reqs', { n: primaryItem.uni.admissionRequirements.length }) : t('route.primary.reqsWorld')}</p>
                    {!primaryItem.budget && <p className="text-amber-700 dark:text-amber-300">{t('route.misfit.budget')}</p>}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={confirm} disabled={!primaryDraft || primaryDraft === (route.primaryId || '')} className="ar-btn ar-btn-primary ar-btn-sm">
                    <Check className="w-3.5 h-3.5" /> {t('route.change.confirm')}
                  </button>
                  <button type="button" onClick={cancel} className="ar-btn ar-btn-quiet ar-btn-sm">
                    <X className="w-3.5 h-3.5" /> {t('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => startEdit('primary')} className="ar-btn ar-btn-secondary ar-btn-sm">
                {t(view.primary.primary ? 'route.primary.change' : 'route.primary.choose')}
              </button>
            )}
            <div>
              <Sub className="mb-2">{t('route.backups.title')}</Sub>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mb-2">{t('route.backups.text')}</p>
              <div className="flex flex-wrap gap-1.5">
                {view.list.items
                  .filter((it) => it.uni.id !== view.primary.primary?.uni.id)
                  .map((it) => (
                    <button key={it.uni.id} type="button" aria-pressed={backupIds.includes(it.uni.id)} onClick={() => setBackups(backupIds.includes(it.uni.id) ? backupIds.filter((x) => x !== it.uni.id) : [...backupIds, it.uni.id])} className="ar-chip">
                      {it.uni.shortName} {it.known && <span className="font-mono text-[11px] opacity-70">≈{it.probability}%</span>}
                    </button>
                  ))}
              </div>
            </div>
          </>
        )}
      </Card>

      {/* History */}
      <section className="ar-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <History className="w-4 h-4 text-slate-500 dark:text-zinc-400" /> {t('route.history.title')}
        </h2>
        {history.length ? (
          <ol className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {history.slice(0, 20).map((h) => (
              <li key={h.id} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 py-3">
                <span className="font-mono text-xs text-slate-400 dark:text-zinc-500 tabular-nums shrink-0 sm:w-24">{formatDate(h.at.slice(0, 10), lang, { day: 'numeric', month: 'short' })}</span>
                <span className="flex-1 min-w-0 text-sm text-slate-700 dark:text-zinc-200 leading-snug">
                  <span className="font-medium text-slate-900 dark:text-white">{t(`route.decision.${h.decision}`)}:</span> {decisionLabel(h.decision, h.from, t)} → {decisionLabel(h.decision, h.to, t)}
                </span>
                {h.from && h.from !== current(h.decision) && (
                  <button type="button" onClick={() => decide(h.decision, h.from)} className="ar-btn ar-btn-quiet ar-btn-sm self-start sm:self-auto shrink-0">
                    <RotateCcw className="w-3.5 h-3.5" /> {t('route.history.revert')}
                  </button>
                )}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-2">{t('route.history.empty')}</p>
        )}
      </section>
    </div>
  );
};
