// Result of the applicant test: the applicant's chart with the route, readiness, three realistic universities, the AI verdict and what to do next.
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, LayoutDashboard, AlertCircle, ShieldCheck, Loader2, GraduationCap, CalendarClock, Briefcase, CheckCircle2, UserPlus } from 'lucide-react';
import type { ApplicantProfile, DiagnosticResult, NavTarget } from '../../types';
import type { UserAccount } from '../../lib/auth';
import { aiApi, isNetworkError, type QuickVerdict } from '../../lib/api';
import { useI18n } from '../../i18n/I18nContext';
import { useProgressCaptions } from '../../hooks/useProgressCaptions';
import { UNIVERSITY_DATABASE } from '../../data/universities';
import { pickTargetUniversities } from '../../../shared/logic/match.js';
import { UniversityCrest } from '../ui/UniversityCrest';
import { renderInline } from '../ui/Markdown';
import { ChanceRadar } from '../radar/ChanceRadar';
import { ProfileRadar } from '../radar/ProfileRadar';
import { buildPoints, buildSectors, radarPool } from '../radar/model';
import { ChanceScale, ReadinessChart, TierBadge } from '../radar/parts';

/** The pause between the last answer and the verdict: the applicant's real points are already flying out on the dial. */
export const TestAnalyzing: React.FC<{ profile: ApplicantProfile }> = ({ profile }) => {
  const { t } = useI18n();
  const captions = useMemo(() => [t('quick.analyzing.1'), t('quick.analyzing.2'), t('quick.analyzing.3'), t('quick.analyzing.4')], [t]);
  const caption = useProgressCaptions(true, captions, 600);
  const pool = useMemo(() => radarPool(UNIVERSITY_DATABASE, profile.targetTrack), [profile.targetTrack]);
  const sectors = useMemo(() => buildSectors(pool), [pool]);
  const points = useMemo(() => buildPoints(profile, pool, sectors), [profile, pool, sectors]);
  return (
    <div className="min-h-[60vh] flex items-center justify-center py-4 sm:py-8">
      <div className="dark relative isolate w-full max-w-md rounded-3xl border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] overflow-hidden animate-scaleIn shadow-[0_30px_80px_-40px_rgb(36_89_236/0.6)]" role="status" aria-live="polite" style={{ ['--radar-period' as string]: '3s' }}>
        <div className="ar-sky" aria-hidden />
        <div className="ar-stars" aria-hidden />
        <div className="relative p-3 sm:p-4">
          <ChanceRadar points={points} sectors={sectors} sweep ariaLabel={t('radar.own.aria')} className="!bg-transparent" />
        </div>
        <div className="relative px-6 pb-6 text-center">
          <p className="ar-kicker justify-center">{t('test.kicker')}</p>
          <h2 className="text-xl font-semibold text-[var(--ink-strong)] mt-2">{t('quick.analyzing.title')}</h2>
          <p className="text-sm text-[var(--muted)] mt-1.5 min-h-[1.5rem]">{caption}</p>
          <div className="ar-progress mt-4">
            <span className="animate-quick-fill !bg-[var(--signal)]" />
          </div>
        </div>
      </div>
    </div>
  );
};

interface TestResultProps {
  currentUser: UserAccount | null;
  profile: ApplicantProfile;
  diagnostic: DiagnosticResult;
  onRetake: () => void;
  /** Cabinet home for the signed-in applicant, the title page for a guest */
  onHome: () => void;
  /** Guests: save the result by creating an account */
  onRegister?: () => void;
  onNavigate?: (target: NavTarget) => void;
}

export const TestResult: React.FC<TestResultProps> = ({ currentUser, profile, diagnostic, onRetake, onHome, onRegister, onNavigate }) => {
  const { t, tx, lang } = useI18n();
  const picks = useMemo(() => pickTargetUniversities(profile, UNIVERSITY_DATABASE, { limit: 3 }), [profile]);
  const pickedUnis = useMemo(() => picks.map((p) => ({ pick: p, uni: UNIVERSITY_DATABASE.find((u) => u.id === p.id)! })).filter((x) => x.uni), [picks]);

  const [verdict, setVerdict] = useState<QuickVerdict | null>(null);
  const [verdictState, setVerdictState] = useState<'idle' | 'loading' | 'done' | 'offline'>('idle');
  const verdictKey = `${lang}:${profile.assessmentUpdatedAt || ''}`;

  useEffect(() => {
    if (!profile.assessmentLevel) return;
    let cancelled = false;
    const cacheKey = `admitroute_quick_verdict:${verdictKey}`;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        setVerdict(JSON.parse(cached));
        setVerdictState('done');
        return;
      }
    } catch {
      /* ignore */
    }
    setVerdictState('loading');
    aiApi
      .quickVerdict(profile, lang)
      .then((res) => {
        if (cancelled) return;
        if (!res.verdict) {
          setVerdictState('offline');
          return;
        }
        setVerdict(res);
        setVerdictState('done');
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(res));
        } catch {
          /* ignore */
        }
      })
      .catch((err) => {
        if (cancelled) return;
        void isNetworkError(err);
        setVerdictState('offline');
      });
    return () => {
      cancelled = true;
    };
    // Re-run only when a new set of answers lands (assessmentUpdatedAt) or the language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verdictKey]);

  const who = profile.firstName || currentUser?.firstName;
  const resultTitle = t('quick.result.title');
  const readiness = diagnostic.readiness;
  const axes = [
    { label: t('quick.bar.academic'), value: readiness.academic },
    { label: t('quick.bar.language'), value: readiness.language },
    { label: t('quick.bar.portfolio'), value: readiness.portfolio },
    { label: t('quick.bar.finance'), value: readiness.financialFeasibility },
  ];
  const insights = [
    ...diagnostic.bottlenecks.slice(0, 2).map((b) => ({ kind: 'risk' as const, title: b.title, text: b.action })),
    ...diagnostic.strengths.slice(0, 1).map((s) => ({ kind: 'strength' as const, title: s.title, text: s.desc })),
  ];

  const nextSteps: { icon: React.FC<{ className?: string }>; key: string; target: NavTarget }[] = [
    { icon: GraduationCap, key: 'test.next.universities', target: { section: 'universities', sub: 'pick' } },
    { icon: CalendarClock, key: 'test.next.deadlines', target: { section: 'deadlines' } },
    { icon: Briefcase, key: 'test.next.portfolio', target: { section: 'portfolio' } },
  ];

  return (
    <div className="space-y-5 sm:space-y-6 py-2 sm:py-4">
      <header className="animate-fadeInUp">
        <p className="ar-kicker">{t('quick.result.kicker')}</p>
        <h1 className="mt-3 text-[1.875rem] sm:text-[2.5rem] leading-[1.08] font-bold tracking-[-0.03em] text-slate-950 dark:text-white [text-wrap:balance]">
          {who ? `${who}, ${resultTitle}` : resultTitle.charAt(0).toUpperCase() + resultTitle.slice(1)}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 mt-3 leading-relaxed max-w-2xl">{t('quick.result.subtitle')}</p>
      </header>

      {/* The main accent of the result: the route draws itself to the model's realistic pick */}
      <ProfileRadar
        profile={profile}
        labelIds={picks.map((p) => p.id)}
        sweep
        actions={
          currentUser && onNavigate
            ? () => (
                <button type="button" onClick={() => onNavigate({ section: 'universities', sub: 'pick' })} className="ar-btn ar-btn-secondary w-full">
                  {t('quick.result.allUnis', { n: UNIVERSITY_DATABASE.length })} <ArrowRight />
                </button>
              )
            : undefined
        }
      />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="ar-card p-5 sm:p-6 lg:col-span-5 min-w-0 animate-fadeInUp-delay-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('landing.card.readiness')}</h2>
          <ReadinessChart axes={axes} overall={readiness.overall} caption={t('radar.index')} className="mt-2" />
        </div>

        <div className="ar-card lg:col-span-7 min-w-0 animate-fadeInUp-delay-1 flex flex-col">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white px-5 sm:px-6 pt-5 sm:pt-6 pb-3">{t('quick.result.picks')}</h2>
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)] flex-1">
            {pickedUnis.map(({ pick, uni }) => (
              <li key={uni.id} className="flex items-start gap-3.5 px-5 sm:px-6 py-4">
                <UniversityCrest uni={uni} size={44} rounded="rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{uni.shortName}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {uni.flag} {uni.city}, {uni.country}
                      </p>
                    </div>
                    <p className="shrink-0 font-display text-xl font-semibold leading-none tabular-nums text-slate-950 dark:text-white">
                      ~{pick.probability}
                      <span className="text-sm align-[3px]">%</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3 mt-2.5">
                    <TierBadge tier={pick.tier} className="shrink-0" />
                    <ChanceScale value={pick.probability} className="flex-1 min-w-0 pt-0.5" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="ar-card p-5 sm:p-6 lg:col-span-7 min-w-0 animate-fadeInUp-delay-2">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white leading-tight">{t('quick.verdict.title')}</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">{t('quick.verdict.sub')}</p>
            </div>
            {verdict?.model && verdictState === 'done' && (
              <span className="hidden sm:inline-block ar-badge font-mono font-medium truncate max-w-[10rem]" title={verdict.model}>
                {verdict.model.split(':').pop()}
              </span>
            )}
          </div>

          {verdictState === 'loading' && (
            <div className="space-y-2.5" aria-live="polite">
              <div className="skeleton h-3.5 w-full" />
              <div className="skeleton h-3.5 w-11/12" />
              <div className="skeleton h-3.5 w-4/5" />
              <p className="text-xs text-slate-500 dark:text-zinc-400 pt-1 inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('quick.verdict.loading')}
              </p>
            </div>
          )}

          {verdictState !== 'loading' && (
            <div className="space-y-4">
              <p className="text-[15px] leading-relaxed text-slate-700 dark:text-zinc-300">{verdictState === 'done' && verdict ? renderInline(verdict.verdict, 'qv') : tx(diagnostic.strategicAdvice)}</p>
              {verdictState === 'done' && verdict && verdict.focus.length > 0 && (
                <ol className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
                  {verdict.focus.map((f, i) => (
                    <li key={i} className="flex items-baseline gap-3 py-2.5 text-sm text-slate-700 dark:text-zinc-300 leading-snug">
                      <span className="ar-micro text-[var(--signal-ink)] shrink-0 tabular-nums">
                        {t('quick.verdict.focus')} {i + 1}
                      </span>
                      <span className="min-w-0">{renderInline(f, `qf${i}`)}</span>
                    </li>
                  ))}
                </ol>
              )}
              {verdictState === 'offline' && (
                <p className="text-xs text-slate-500 dark:text-zinc-400 inline-flex items-start gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px" /> {t('quick.verdict.offline')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* What next: the cabinet tools for an account, saving the result for a guest */}
        <div className="ar-callout lg:col-span-5 min-w-0 p-5 sm:p-6 animate-fadeInUp-delay-2 flex flex-col">
          <p className="ar-kicker mb-2">{t('test.next.kicker')}</p>
          {currentUser && onNavigate ? (
            <>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">{t('test.next.title')}</h3>
              <ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
                {nextSteps.map(({ icon: Icon, key, target }) => (
                  <li key={key}>
                    <button type="button" onClick={() => onNavigate(target)} className="group w-full flex items-center gap-3 py-3 text-left">
                      <Icon className="w-[18px] h-[18px] text-slate-500 dark:text-zinc-400 shrink-0" />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{t(key)}</span>
                        <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{t(`${key}.hint`)}</span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--signal-ink)] group-hover:translate-x-0.5 transition shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">{t('quick.guest.title')}</h3>
              <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1.5 leading-relaxed">{t('quick.guest.subtitle')}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700 dark:text-zinc-300">
                {['test.guest.p1', 'test.guest.p2', 'test.guest.p3'].map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--tier-safety)] shrink-0 mt-0.5" /> <span className="min-w-0">{t(k)}</span>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={onRegister} className="ar-btn ar-btn-primary ar-btn-lg mt-6 w-full sm:w-auto sm:self-start">
                <UserPlus /> {t('auth.register')}
              </button>
            </>
          )}
        </div>
      </section>

      {insights.length > 0 && (
        <section className="space-y-3 animate-fadeInUp-delay-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t('quick.insights')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {insights.map((ins, i) => (
              <div key={i} className="ar-card p-4 min-w-0">
                <span className={`inline-flex items-center gap-1.5 ar-micro mb-2 ${ins.kind === 'risk' ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                  {ins.kind === 'risk' ? <AlertCircle className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                  {t(ins.kind === 'risk' ? 'quick.insight.risk' : 'quick.insight.strength')}
                </span>
                <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{tx(ins.title)}</p>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">{tx(ins.text)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2">
        <button type="button" onClick={onRetake} className="ar-btn ar-btn-secondary w-full sm:w-auto">
          <RotateCcw /> {t('quick.result.retake')}
        </button>
        <button type="button" onClick={onHome} className="ar-btn ar-btn-secondary w-full sm:w-auto">
          <LayoutDashboard /> {t('quick.result.home')}
        </button>
      </div>
    </div>
  );
};
