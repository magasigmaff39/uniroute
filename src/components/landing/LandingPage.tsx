import { uniShort } from '../../utils/uniName';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, BarChart3, ShieldCheck, CalendarClock, FileText, Compass, MessageCircle, UserPlus, Lock, GraduationCap, School, BookOpen, Check, Timer, LayoutDashboard, ClipboardList } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useRevealObserver } from '../../hooks/useReveal';
import { UNIVERSITY_BY_ID, UNIVERSITY_COUNTS, UNIVERSITY_DATABASE } from '../../data/universities';
import { PROFESSIONS } from '../../../shared/data/professions.js';
import { HeroSection } from './HeroSection';
import { UniversityCrest } from '../ui/UniversityCrest';
import { BrandLogo } from '../ui/Brand';

interface LandingPageProps {
  onRegister: () => void;
  onLogin: () => void;
  onStartQuickTest?: () => void;
}

const FEATURES = [
  { icon: BarChart3, key: 'f1' },
  { icon: ShieldCheck, key: 'f2' },
  { icon: CalendarClock, key: 'f3' },
  { icon: FileText, key: 'f4' },
  { icon: Compass, key: 'f5' },
  { icon: MessageCircle, key: 'f6' },
];

const HOW_STEPS = ['1', '2', '3', '4', '5', '6'];
const REG_STEPS = ['1', '2', '3', '4'];
const QUICK_PREVIEW_IDS = ['nu', 'kaist', 'tum'];
const INDEX_IDS = ['nu', 'kaist', 'mit', 'stanford', 'aitu', 'harvard', 'kbtu', 'nus', 'kimep', 'yale', 'sdu', 'hkust', 'princeton', 'snu', 'columbia', 'utokyo', 'caltech', 'tsinghua', 'nyuad', 'duke'];

const two = (n: number) => String(n).padStart(2, '0');

/** Counts up to the value the first time it scrolls into view; reduced motion shows the value at once. */
const CountUp: React.FC<{ value: number; suffix?: string }> = ({ value, suffix = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    let reduced = false;
    try {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      /* ignore */
    }
    if (!el || reduced || !('IntersectionObserver' in window)) return;
    let raf = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - start) / 1100);
          setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        setShown(0);
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);
  return (
    <span ref={ref} className="tabular-nums">
      {shown}
      {suffix}
    </span>
  );
};

/** Section heading: a numbered kicker, the title and an optional lead. */
const SectionIntro: React.FC<{ index: number; kicker: string; title: string; subtitle?: string; center?: boolean; className?: string }> = ({ index, kicker, title, subtitle, center, className = '' }) => (
  <div className={`reveal ${center ? 'text-center mx-auto [&_.ar-kicker]:justify-center' : ''} ${className}`}>
    <p className="ar-kicker">
      <span className="tabular-nums">{two(index)}</span>
      <span aria-hidden className="w-6 h-px bg-[var(--line-strong)]" />
      {kicker}
    </p>
    <h2 className="mt-4 text-[clamp(1.75rem,5.4vw,2.75rem)] leading-[1.1] font-bold tracking-[-0.028em] text-[var(--ink-strong)] [text-wrap:balance]">{title}</h2>
    {subtitle && <p className={`mt-4 text-base leading-relaxed text-[var(--muted)] max-w-xl ${center ? 'mx-auto' : ''}`}>{subtitle}</p>}
  </div>
);

export const LandingPage: React.FC<LandingPageProps> = ({ onRegister, onLogin, onStartQuickTest }) => {
  const { t } = useI18n();
  const root = useRevealObserver<HTMLDivElement>();
  const startTest = onStartQuickTest || onRegister;

  const indexed = INDEX_IDS.map((id) => UNIVERSITY_BY_ID.get(id)).filter((u): u is NonNullable<typeof u> => Boolean(u));
  const indexItems = indexed.length ? indexed : UNIVERSITY_DATABASE.slice(0, 20);

  const stats: { value: number; suffix?: string; label: string }[] = [
    { value: UNIVERSITY_COUNTS.total, label: t('landing.stat.unis') },
    { value: 4, label: t('landing.stat.regions') },
    { value: PROFESSIONS.length, label: t('landing.stat.professions') },
    { value: 3, label: t('landing.stat.langs') },
  ];

  return (
    <div ref={root} className="relative">
      <HeroSection onStart={startTest} onLogin={onLogin} />

      {/* ------------------------------------------------------------ THE BASE IN NUMBERS: a card that rises over the sky's edge */}
      <section aria-label={t('landing.marquee')} className="relative z-10 ar-wrap -mt-6 sm:-mt-10">
        <dl className="reveal grid grid-cols-2 lg:grid-cols-4 rounded-3xl border border-[var(--line)] bg-[var(--surface-raised)] shadow-[0_30px_60px_-36px_rgb(11_14_22/0.3)] overflow-hidden">
          {stats.map((s, i) => (
            // The key must not depend on the text: a language switch would mount new, never-revealed elements.
            <div key={i} className={`flex flex-col px-4 sm:px-7 py-6 sm:py-8 border-[var(--line)] ${i % 2 ? 'border-l' : ''} ${i < 2 ? 'border-b lg:border-b-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}>
              {/* Term first for screen readers, the number first for the eye */}
              <dt className="order-last mt-2.5 text-[13px] leading-snug text-[var(--muted)]">{s.label}</dt>
              <dd className="font-display text-[clamp(2.25rem,5.5vw,3.5rem)] leading-none font-semibold tracking-[-0.04em] text-[var(--ink-strong)]">
                <span className="ar-gradient-text-auto">
                  <CountUp value={s.value} suffix={s.suffix} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------------------ UNIVERSITIES SLIDING BY */}
      <section aria-label={t('landing.marquee')} className="py-10 sm:py-12">
        <p className="text-center text-xs font-medium uppercase tracking-[0.14em] text-[var(--muted)] mb-5">{t('landing.marquee')}</p>
        <div className="ar-marquee overflow-hidden" tabIndex={0}>
          <ul className="ar-marquee-track flex w-max gap-3 pr-3">
            {[...indexItems, ...indexItems].map((u, i) => (
              <li key={`${u.id}-${i}`} aria-hidden={i >= indexItems.length} className="shrink-0 inline-flex items-center gap-2.5 h-12 pl-1.5 pr-4 rounded-full border border-[var(--line)] bg-[var(--surface-raised)] text-sm font-semibold text-[var(--ink)] whitespace-nowrap">
                <UniversityCrest uni={u} size={36} rounded="rounded-full" />
                {uniShort(u)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------ ONE TEST → CABINET: two stops of one route */}
      <section id="levels" className="ar-wrap py-14 sm:py-20 scroll-mt-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-10">
          <SectionIntro index={1} kicker={t('landing.levels.kicker')} title={t('landing.levels.title')} subtitle={t('landing.levels.subtitle')} className="lg:col-span-5 lg:sticky lg:top-24 lg:self-start" />

          <ol className="reveal lg:col-span-7 relative space-y-5">
            <span aria-hidden className="reveal-line-y absolute left-[11px] top-9 bottom-24 w-px bg-[linear-gradient(to_bottom,var(--signal),transparent)]" />

            <li className="relative pl-10">
              <span aria-hidden className="absolute left-[5px] top-7 ar-waypoint !w-3.5 !h-3.5" />
              <article className="ar-card ar-card-lift p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="ar-badge ar-badge-signal">
                    <ClipboardList className="w-3.5 h-3.5" /> {t('landing.levels.quick.badge')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                    <Timer className="w-3.5 h-3.5" /> {t('landing.levels.quick.time')}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-[var(--ink-strong)] mt-4 [text-wrap:balance]">{t('landing.levels.quick.title')}</h3>
                <p className="text-sm text-[var(--muted)] mt-2 leading-relaxed">{t('landing.levels.quick.text')}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-5 pt-5 border-t border-[var(--line)]">
                  <ul className="space-y-2.5 text-sm text-[var(--ink)]">
                    {['1', '2', '3'].map((k) => (
                      <li key={k} className="flex items-start gap-2.5">
                        <span className="mt-0.5 w-4 h-4 rounded-full flex items-center justify-center bg-[color-mix(in_srgb,var(--tier-safety)_16%,transparent)] text-[var(--tier-safety)] shrink-0">
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </span>
                        {t(`landing.levels.quick.p${k}`)}
                      </li>
                    ))}
                  </ul>
                  <div>
                    <p className="text-xs font-medium text-[var(--muted)] mb-2.5">{t('landing.levels.quick.preview')}</p>
                    <div className="flex items-center gap-2 flex-wrap">
                      {QUICK_PREVIEW_IDS.map((id) => UNIVERSITY_BY_ID.get(id))
                        .filter(Boolean)
                        .map((u) => (
                          <span key={u!.id} className="inline-flex items-center gap-2 h-9 pl-1 pr-3 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] text-[13px] font-medium text-[var(--ink)]">
                            <UniversityCrest uni={u!} size={26} rounded="rounded-full" />
                            {uniShort(u)}
                          </span>
                        ))}
                    </div>
                  </div>
                </div>

                <button type="button" onClick={startTest} className="ar-btn ar-btn-primary mt-6 w-full sm:w-auto group">
                  {t('landing.cta.quick')} <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
                </button>
              </article>
            </li>

            <li className="relative pl-10">
              <span aria-hidden className="absolute left-[5px] top-7 ar-waypoint !w-3.5 !h-3.5 !bg-[var(--brand)]" />
              <article className="ar-card ar-card-lift p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="ar-badge ar-badge-blue">
                    <LayoutDashboard className="w-3.5 h-3.5" /> {t('landing.levels.detailed.badge')}
                  </span>
                  <span className="text-xs font-medium text-[var(--muted)]">{t('landing.levels.detailed.time')}</span>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-[var(--ink-strong)] mt-4 [text-wrap:balance]">{t('landing.levels.detailed.title')}</h3>
                <p className="text-sm text-[var(--muted)] mt-2 leading-relaxed">{t('landing.levels.detailed.text')}</p>

                <div className="mt-5 pt-5 border-t border-[var(--line)]">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--muted)] mb-2">
                    <span>{t('landing.levels.detailed.preview')}</span>
                    <span className="tabular-nums font-semibold text-[var(--ink-strong)]">7</span>
                  </div>
                  {/* The seven steps of the applicant test (a fact, not a score) */}
                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: 7 }, (_, i) => (
                      <div key={i} className="h-1 rounded-full bg-[var(--signal)]" style={{ opacity: 0.35 + i * 0.1 }} />
                    ))}
                  </div>
                </div>

                <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5 text-sm text-[var(--ink)]">
                  {['1', '2', '3', '4'].map((k) => (
                    <li key={k} className="flex items-start gap-2.5">
                      <span className="mt-0.5 w-4 h-4 rounded-full flex items-center justify-center bg-[color-mix(in_srgb,var(--tier-safety)_16%,transparent)] text-[var(--tier-safety)] shrink-0">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                      {t(`landing.levels.detailed.p${k}`, { n: UNIVERSITY_COUNTS.total })}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 inline-flex items-center gap-2 text-[13px] text-[var(--muted)]">
                  <Lock className="w-3.5 h-3.5" /> {t('landing.levels.detailed.note')}
                </p>
              </article>
            </li>
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------ FEATURES */}
      <section id="features" className="relative scroll-mt-16 overflow-hidden">
        <div aria-hidden className="absolute inset-x-0 top-0 h-[520px] pointer-events-none bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,color-mix(in_srgb,var(--signal)_6%,transparent),transparent_70%)]" />
        <div className="relative ar-wrap py-14 sm:py-20">
          <SectionIntro index={2} kicker={t('landing.capabilities')} title={t('landing.capTitle')} subtitle={t('landing.capSubtitle')} center className="max-w-3xl" />

          <ul className="mt-10 sm:mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {FEATURES.map(({ icon: Icon, key }, i) => (
              <li key={key} className={`reveal reveal-d${(i % 3) + 1} group relative ar-card ar-card-lift p-6 sm:p-7 overflow-hidden`}>
                <div aria-hidden className="absolute -right-16 -top-16 w-48 h-48 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-[radial-gradient(circle,color-mix(in_srgb,var(--signal)_9%,transparent),transparent_70%)]" />
                <div className="relative flex items-center justify-between gap-3">
                  <span className="ar-icon-tile !w-12 !h-12 !rounded-2xl transition-transform duration-500 group-hover:-translate-y-0.5">
                    <Icon className="w-[22px] h-[22px]" />
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">{two(i + 1)}</span>
                </div>
                <h3 className="relative text-lg font-semibold text-[var(--ink-strong)] mt-5 [text-wrap:balance]">{t(`landing.${key}.title`)}</h3>
                <p className="relative text-sm text-[var(--muted)] leading-relaxed mt-2">{t(`landing.${key}.text`, { n: UNIVERSITY_COUNTS.total })}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------ AUDIENCE */}
      <section className="ar-wrap py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-10 items-center">
          <SectionIntro index={3} kicker={t('landing.aud.kicker')} title={t('landing.aud.title')} subtitle={t('landing.aud.subtitle')} className="lg:col-span-5" />
          <ul className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { icon: School, key: '1' },
              { icon: BookOpen, key: '2' },
              { icon: GraduationCap, key: '3' },
            ].map(({ icon: Icon, key }, i) => (
              <li key={key} className={`reveal reveal-d${i + 1} ar-card ar-card-lift p-5 sm:p-6`}>
                <span className="ar-icon-tile !w-11 !h-11 !rounded-2xl">
                  <Icon className="w-5 h-5" />
                </span>
                <p className="text-[16px] font-semibold text-[var(--ink-strong)] mt-4 [text-wrap:balance]">{t(`landing.aud.${key}.title`)}</p>
                <p className="text-[13px] text-[var(--muted)] mt-1.5 leading-relaxed">{t(`landing.aud.${key}.text`)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------ HOW IT WORKS: the route draws itself, stop by stop */}
      <section id="how" className="ar-wrap py-14 sm:py-20 scroll-mt-16">
        <SectionIntro index={4} kicker={t('landing.how.kicker')} title={t('landing.how.title')} subtitle={t('landing.how.subtitle')} center className="max-w-3xl" />

        <ol className="reveal relative mt-12 sm:mt-14 grid grid-cols-1 lg:grid-cols-6 gap-x-5 gap-y-0">
          <span aria-hidden className="reveal-line hidden lg:block absolute left-[8%] right-[8%] top-5 h-px bg-[linear-gradient(90deg,transparent,var(--signal)_15%,var(--signal)_85%,transparent)]" />
          <span aria-hidden className="reveal-line-y lg:hidden absolute left-5 top-5 bottom-10 w-px bg-[linear-gradient(to_bottom,var(--signal),transparent)]" />
          {HOW_STEPS.map((key, i) => (
            <li key={key} className={`reveal reveal-d${i + 1} relative flex lg:flex-col lg:items-center lg:text-center gap-4 pb-7 lg:pb-0`}>
              <span className="relative z-10 w-10 h-10 shrink-0 rounded-full flex items-center justify-center font-display text-sm font-medium text-[var(--ink-strong)] bg-[var(--surface-raised)] border border-[var(--line-strong)] shadow-[0_0_0_6px_var(--bg)] tabular-nums">{i + 1}</span>
              <div className="pt-1.5 lg:pt-4">
                <p className="text-[15px] font-semibold text-[var(--ink-strong)] [text-wrap:balance]">{t(`landing.how.${key}.title`)}</p>
                <p className="text-[13px] text-[var(--muted)] mt-1.5 leading-relaxed">{t(`landing.how.${key}.text`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------------------ REGISTRATION: back under the night sky */}
      <section id="register" className="ar-wrap pb-14 sm:pb-20 scroll-mt-20">
        <div className="reveal dark relative isolate overflow-hidden rounded-[1.75rem] border border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] shadow-[0_40px_90px_-48px_rgb(11_14_22/0.7)]">
          <div className="ar-sky" aria-hidden />
          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-x-10 gap-y-8 p-6 sm:p-10 lg:p-14 items-center">
            <div className="lg:col-span-6">
              <p className="ar-kicker">
                <span className="tabular-nums">05</span>
                <span aria-hidden className="w-6 h-px bg-[var(--line-strong)]" />
                {t('landing.reg.kicker')}
              </p>
              <h2 className="mt-4 text-[clamp(2rem,6vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.03em] text-[var(--ink-strong)] [text-wrap:balance]">{t('landing.reg.title')}</h2>
              <p className="mt-4 text-base leading-relaxed text-zinc-300 max-w-lg">{t('landing.reg.subtitle')}</p>

              <div className="mt-7 flex flex-col min-[440px]:flex-row gap-3">
                <button type="button" onClick={onRegister} className="ar-btn ar-btn-glow ar-btn-lg group">
                  <UserPlus />
                  {t('landing.reg.cta')}
                  <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
                </button>
                <button type="button" onClick={onLogin} className="ar-btn ar-btn-secondary ar-btn-lg">
                  {t('landing.reg.haveAccount')} <span className="text-[var(--accent)]">{t('landing.reg.login')}</span>
                </button>
              </div>

              <p className="mt-5 text-[13px] text-[var(--muted)] flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 shrink-0" /> {t('landing.locked')}
              </p>
            </div>

            <ol className="lg:col-span-6 space-y-2.5">
              {REG_STEPS.map((key, i) => (
                <li key={key} className={`reveal reveal-d${i + 1} ar-glass flex items-center gap-4 px-4 py-3.5`}>
                  <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-display text-sm font-medium text-[var(--ink-strong)] border border-white/15 tabular-nums">{i + 1}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[var(--ink-strong)]">{t(`landing.reg.${key}.title`)}</span>
                    <span className="block text-[13px] text-[var(--muted)] mt-0.5">{t(`landing.reg.${key}.text`)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <footer className="border-t border-[var(--line)] bg-[var(--surface)]">
        <div className="ar-wrap py-10 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="space-y-3">
            <BrandLogo tagline={t('header.tagline')} />
            <p className="text-[13px] text-[var(--muted)] max-w-xs leading-relaxed">{t('landing.footer.made')}</p>
          </div>

          <nav aria-label={t('nav.sections')} className="grid grid-cols-2 gap-x-6 text-sm">
            {[
              ['#features', t('landing.nav.features')],
              ['#how', t('landing.nav.how')],
              ['#register', t('landing.nav.register')],
            ].map(([href, label]) => (
              <a key={href} href={href} className="min-h-11 inline-flex items-center text-[var(--ink)] opacity-80 hover:opacity-100 hover:text-[var(--accent)] transition-colors">
                {label}
              </a>
            ))}
            <button type="button" onClick={onLogin} className="min-h-11 inline-flex items-center text-left text-[var(--ink)] opacity-80 hover:opacity-100 hover:text-[var(--accent)] transition-colors">
              {t('landing.nav.login')}
            </button>
          </nav>

          <div className="md:text-right text-[13px] text-[var(--muted)] space-y-1">
            <p>
              © {new Date().getFullYear()} UniRoute · {t('landing.footer.rights')}
            </p>
            <p>Қазақша · English · Русский</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
