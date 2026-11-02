import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Link2, Loader2, Trash2, UsersRound, ShieldCheck, Landmark, ListChecks, MessageSquareText, GraduationCap, ExternalLink, CalendarClock } from 'lucide-react';
import type { ApplicantProfile, DeadlineItem, University } from '../../types';
import type { Planner } from '../../hooks/usePlanner';
import type { TasksStore } from '../../hooks/useTasks';
import { shareApi, type ShareComment, type ShareInfo, type ShareScope } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../../context/ToastContext';
import { SectionHeader, SectionTabs, Meter } from '../cabinet/ui';
import { UniversityCrest } from '../ui/UniversityCrest';
import { WritingStudio } from '../writing/WritingStudio';
import { describeApiError, daysText, formatDate } from '../planner/ui';
import { sortDeadlines } from '../../utils/deadlines';
import { RECOMMENDER_GUIDES } from '../../../shared/data/graduate.js';

export type FamilyTab = 'access' | 'parents' | 'recommenders' | 'mentors';

interface FamilySectionProps {
  profile: ApplicantProfile;
  planner: Planner;
  universities: University[];
  deadlines: DeadlineItem[];
  tasks: TasksStore;
  docsProgress: { required: number; uploadedRequired: number; percent: number } | null;
  initialTab?: FamilyTab;
}

const SCOPES: ShareScope[] = ['parent', 'recommender', 'mentor'];
const DEFAULT_RATE = 520;
const shareUrl = (token: string) => `${window.location.origin}${window.location.pathname}?share=${encodeURIComponent(token)}`;

/** Proof-of-funds rules parents ask about most (orientation; every consulate publishes the current amount). */
const FUNDS_RULES = ['uk', 'us', 'de', 'ca', 'kr'];

export const FamilySection: React.FC<FamilySectionProps> = ({ profile, planner, universities, deadlines, tasks, docsProgress, initialTab }) => {
  const { t, tx, lang } = useI18n();
  const { notify } = useToast();
  const [tab, setTab] = useState<FamilyTab>(initialTab || (profile.userRole === 'parent' ? 'parents' : 'access'));

  // Guest links
  const [shares, setShares] = useState<ShareInfo[]>([]);
  const [comments, setComments] = useState<ShareComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [scope, setScope] = useState<ShareScope>('parent');
  const [label, setLabel] = useState('');
  const [days, setDays] = useState(30);
  const [fresh, setFresh] = useState<{ id: string; url: string } | null>(null);
  // The moment the page opened: enough to mark expired links, and stable across renders.
  const [openedAt] = useState(() => Date.now());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, c] = await Promise.all([shareApi.list(), shareApi.comments()]);
      setShares(s.items);
      setComments(c.items);
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, t]);

  useEffect(() => {
    if (tab === 'access') void load();
  }, [tab, load]);

  const create = async (s: ShareScope = scope) => {
    try {
      const res = await shareApi.create(s, label.trim(), days);
      const url = shareUrl(res.token);
      setFresh({ id: res.share.id, url });
      setShares((list) => [res.share, ...list]);
      setLabel('');
      try {
        await navigator.clipboard.writeText(url);
        notify(t('family.link.copied'), 'success');
      } catch {
        /* the link stays visible to copy by hand */
      }
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    }
  };

  const revoke = async (id: string) => {
    if (!window.confirm(t('family.link.revokeConfirm'))) return;
    try {
      await shareApi.revoke(id);
      setShares((list) => list.filter((s) => s.id !== id));
      setComments((list) => list.filter((c) => c.shareId !== id));
      if (fresh?.id === id) setFresh(null);
    } catch (err) {
      notify(describeApiError(t, err), 'error');
    }
  };

  // Parent budget
  const [years, setYears] = useState<number>(profile.studyGoal === 'master' ? 2 : 4);
  const [rate, setRate] = useState<number>(DEFAULT_RATE);
  const [extras, setExtras] = useState({ insurance: 600, flights: 1200, visa: 300 });
  const [withGrant, setWithGrant] = useState<Record<string, boolean>>({});
  const budget = useMemo(
    () =>
      universities.map((u) => {
        const tuition = withGrant[u.id] && u.hasFullGrantOrScholarship ? 0 : u.tuitionUSDPerYear;
        const perYear = tuition + u.livingCostUSDPerYear + extras.insurance + extras.flights;
        return { u, tuition, perYear, total: perYear * years + extras.visa };
      }),
    [universities, withGrant, extras, years],
  );
  const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
  const tenge = (n: number) => `${Math.round(n * (rate || DEFAULT_RATE)).toLocaleString('ru-RU')} ₸`;

  const upcoming = sortDeadlines(deadlines.filter((d) => ['urgent', 'soon', 'upcoming'].includes(d.status)), 'date').slice(0, 5);
  const doneTasks = tasks.tasks.filter((x) => x.status === 'done').length;

  const tabs: FamilyTab[] = ['access', 'parents', 'recommenders', 'mentors'];
  return (
    <div className="space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('nav.section.family')} title={t('family.title')} subtitle={t('family.subtitle')} />
      <SectionTabs<FamilyTab> value={tab} onChange={setTab} items={tabs.map((id) => ({ id, label: t(`family.tab.${id}`) }))} />

      {tab === 'access' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('family.link.title')}</h2>
              <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">{t('family.link.text')}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2" role="radiogroup" aria-label={t('family.link.title')}>
              {SCOPES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={scope === s} onClick={() => setScope(s)} className="ar-chip !items-start !justify-start text-left whitespace-normal min-h-16 py-2.5">
                  <span>
                    <span className="block font-semibold">{t(`family.scope.${s}`)}</span>
                    <span className="block text-xs opacity-80 mt-0.5">{t(`family.scope.${s}.hint`)}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="block flex-1 min-w-[200px]">
                <span className="ar-label">{t('family.link.label')}</span>
                <input className="ar-input min-h-10 py-2" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t(`family.link.labelPh.${scope}`)} />
              </label>
              <label className="block">
                <span className="ar-label">{t('family.link.days')}</span>
                <select className="ar-input min-h-10 py-2 w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                  {[7, 30, 90, 180].map((d) => (
                    <option key={d} value={d}>
                      {t('family.link.daysN', { n: d })}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => create()} className="ar-btn ar-btn-primary">
                <Link2 className="w-4 h-4" /> {t('family.link.create')}
              </button>
            </div>
            {fresh && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10 space-y-2">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">{t('family.link.ready')}</p>
                <div className="flex gap-2">
                  <input readOnly value={fresh.url} className="ar-input min-h-9 py-1.5 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label={t('family.link.ready')} />
                  <button
                    type="button"
                    onClick={() => navigator.clipboard.writeText(fresh.url).then(() => notify(t('family.link.copied'), 'success'), () => undefined)}
                    className="ar-btn ar-btn-secondary ar-btn-sm shrink-0"
                  >
                    <Copy className="w-4 h-4" /> {t('write.copy')}
                  </button>
                </div>
                <p className="text-xs text-emerald-900/80 dark:text-emerald-100/80">{t('family.link.once')}</p>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{t('family.link.privacy')}</p>
          </section>

          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('family.link.list')}</h3>
            {loading && (
              <p className="text-sm text-slate-500 flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" /> {t('common.loading')}
              </p>
            )}
            {!loading && shares.length === 0 && <p className="text-sm text-slate-500 dark:text-zinc-400">{t('family.link.none')}</p>}
            <ul className="divide-y divide-[var(--line)]">
              {shares.map((s) => {
                const expired = Date.parse(s.expiresAt) < openedAt;
                return (
                  <li key={s.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {t(`family.scope.${s.scope}`)}
                        {s.label ? <span className="font-normal text-slate-500 dark:text-zinc-400"> · {s.label}</span> : null}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {expired ? t('family.link.expired') : t('family.link.until', { date: formatDate(s.expiresAt, lang, { day: 'numeric', month: 'short', year: 'numeric' }) })} · {t('family.link.views', { n: s.views })}
                      </p>
                    </div>
                    <button type="button" onClick={() => revoke(s.id)} className="ar-btn ar-btn-danger ar-btn-sm self-start sm:self-auto">
                      <Trash2 className="w-4 h-4" /> {t('family.link.revoke')}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <MessageSquareText className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('family.comments')}
            </h3>
            {comments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('family.comments.none')}</p>
            ) : (
              <ul className="space-y-2">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        {c.author} · {t(`family.scope.${c.scope}`)} · {formatDate(c.createdAt, lang, { day: 'numeric', month: 'short' })}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          shareApi
                            .deleteComment(c.id)
                            .then(() => setComments((list) => list.filter((x) => x.id !== c.id)))
                            .catch((err) => notify(describeApiError(t, err), 'error'))
                        }
                        className="ar-btn ar-btn-icon w-8 h-8"
                        aria-label={t('common.delete')}
                        title={t('common.delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-zinc-200 mt-1 whitespace-pre-line">{c.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === 'parents' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                  <Landmark className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('family.budget.title')}
                </h2>
                <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">{t('family.budget.text')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">{t('family.budget.years')}</span>
                  <input type="number" min={1} max={6} value={years} onChange={(e) => setYears(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className="ar-input min-h-9 py-1 w-20" />
                </label>
                {(['insurance', 'flights', 'visa'] as const).map((k) => (
                  <label key={k} className="block">
                    <span className="text-[11px] font-semibold text-slate-500">{t(`family.budget.${k}`)}</span>
                    <input type="number" min={0} step={50} value={extras[k]} onChange={(e) => setExtras((x) => ({ ...x, [k]: Number(e.target.value) || 0 }))} className="ar-input min-h-9 py-1 w-24" />
                  </label>
                ))}
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">{t('lang.budget.rate')}</span>
                  <input type="number" min={100} value={rate} onChange={(e) => setRate(Number(e.target.value) || DEFAULT_RATE)} className="ar-input min-h-9 py-1 w-24" />
                </label>
              </div>
            </div>
            {budget.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">{t('family.budget.empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="text-left text-xs text-slate-500 dark:text-zinc-400 border-b border-[var(--line)]">
                      <th className="py-2 pr-3 font-semibold">{t('family.budget.uni')}</th>
                      <th className="py-2 px-3 font-semibold text-right">{t('family.budget.tuition')}</th>
                      <th className="py-2 px-3 font-semibold text-right">{t('family.budget.living')}</th>
                      <th className="py-2 px-3 font-semibold text-right">{t('family.budget.perYear')}</th>
                      <th className="py-2 pl-3 font-semibold text-right">{t('family.budget.total', { n: years })}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {budget.map(({ u, tuition, perYear, total }) => (
                      <tr key={u.id} className="align-top">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <UniversityCrest uni={u} size={28} rounded="rounded-lg" />
                            <span className="font-semibold text-slate-900 dark:text-white">{u.shortName}</span>
                          </div>
                          {u.tuitionUSDPerYear + u.livingCostUSDPerYear === 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300 max-w-[16rem]">{t('family.budget.aidOnly')}</p>}
                          {u.hasFullGrantOrScholarship && u.tuitionUSDPerYear > 0 && (
                            <label className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400 cursor-pointer">
                              <input type="checkbox" checked={Boolean(withGrant[u.id])} onChange={(e) => setWithGrant((g) => ({ ...g, [u.id]: e.target.checked }))} className="w-3.5 h-3.5 accent-blue-600" /> {t('family.budget.withGrant')}
                            </label>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{money(tuition)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{money(u.livingCostUSDPerYear)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{money(perYear)}</td>
                        <td className="py-2.5 pl-3 text-right tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-white">{money(total)}</span>
                          <span className="block text-xs text-slate-500">≈ {tenge(total)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-zinc-400">{t('family.budget.note')}</p>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="ar-card p-5 sm:p-6 space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('family.safety')}
              </h3>
              {universities.length === 0 && <p className="text-sm text-slate-500 dark:text-zinc-400">{t('family.budget.empty')}</p>}
              {universities.map((u) => (
                <div key={u.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {u.flag} {u.shortName} · {u.city}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{u.campus ? `${u.campus.neighborhoodSafety}/10` : '—'}</span>
                  </div>
                  {u.campus && <Meter value={u.campus.neighborhoodSafety * 10} tone={u.campus.neighborhoodSafety >= 8 ? 'emerald' : 'blue'} />}
                  {u.campus?.neighborhoodNotes && <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{tx(u.campus.neighborhoodNotes)}</p>}
                </div>
              ))}
            </section>
            <section className="ar-card p-5 sm:p-6 space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                <ListChecks className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('family.progress')}
              </h3>
              <Meter value={docsProgress?.percent ?? 0} label={t('family.progress.docs', { done: docsProgress?.uploadedRequired ?? 0, total: docsProgress?.required ?? 0 })} />
              <Meter value={tasks.tasks.length ? (doneTasks / tasks.tasks.length) * 100 : 0} tone="emerald" label={t('family.progress.tasks', { done: doneTasks, total: tasks.tasks.length })} />
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">{t('family.progress.deadlines')}</p>
                {upcoming.length ? (
                  <ul className="space-y-1.5">
                    {upcoming.map((d) => (
                      <li key={d.id} className="text-sm text-slate-700 dark:text-zinc-300 flex items-start justify-between gap-2">
                        <span className="min-w-0">{d.title ?? t(d.titleKey || '', d.titleVars)}</span>
                        <span className="text-xs text-slate-500 shrink-0 flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" /> {daysText(t, d.daysLeft)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-zinc-400">{t('home.w.deadlines.empty')}</p>
                )}
              </div>
            </section>
          </div>

          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('family.funds.title')}</h3>
            <ul className="space-y-2">
              {FUNDS_RULES.map((c) => (
                <li key={c} className="text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white">{t(`family.funds.${c}.title`)}:</span> {t(`family.funds.${c}`)}
                </li>
              ))}
            </ul>
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-sm text-blue-900 dark:border-blue-500/20 dark:bg-blue-500/10 dark:text-blue-100 space-y-1">
              <p className="font-semibold">{t('family.transfer.title')}</p>
              <ul className="list-disc pl-4 space-y-0.5 text-[13px]">
                {[1, 2, 3, 4].map((i) => (
                  <li key={i}>{t(`family.transfer.${i}`)}</li>
                ))}
              </ul>
            </div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white pt-2">{t('family.sponsorLetter')}</h4>
            <WritingStudio kinds={['sponsor_letter']} profile={profile} planner={planner} />
          </section>
        </div>
      )}

      {tab === 'recommenders' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('family.rec.title')}</h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">{t('family.rec.text')}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {RECOMMENDER_GUIDES.map((g) => (
                <div key={g.platform} className="rounded-xl border border-[var(--line)] p-3.5">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx(g.platform)}</p>
                  <ol className="mt-2 space-y-1 list-decimal pl-4 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {g.steps.map((s) => (
                      <li key={s}>{tx(s)}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setScope('recommender');
                setTab('access');
              }}
              className="ar-btn ar-btn-secondary ar-btn-sm"
            >
              <Link2 className="w-4 h-4" /> {t('family.rec.link')}
            </button>
          </section>
          <WritingStudio kinds={['brag_sheet', 'recommendation']} profile={profile} planner={planner} />
        </div>
      )}

      {tab === 'mentors' && (
        <div className="space-y-4 animate-fadeIn">
          <section className="ar-card p-5 sm:p-6 space-y-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <UsersRound className="w-5 h-5 text-blue-600 dark:text-blue-300" /> {t('family.mentor.title')}
            </h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">{t('family.mentor.text')}</p>
            <ul className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <li key={i} className="text-sm text-slate-700 dark:text-zinc-300 flex items-start gap-2 leading-relaxed">
                  <GraduationCap className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-300" /> {t(`family.mentor.where.${i}`)}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <a href="https://educationusa.state.gov/find-advising-center" target="_blank" rel="noreferrer" className="ar-btn ar-btn-secondary ar-btn-sm">
                EducationUSA <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setScope('mentor');
                  setTab('access');
                }}
                className="ar-btn ar-btn-primary ar-btn-sm"
              >
                <Link2 className="w-4 h-4" /> {t('family.mentor.link')}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
