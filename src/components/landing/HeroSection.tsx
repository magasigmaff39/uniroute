import React, { useId, useMemo, useState } from 'react';
import { ArrowRight, Check, SlidersHorizontal } from 'lucide-react';
import type { ApplicantProfile, BudgetTier, IntendedMajor } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UNIVERSITY_BY_ID, UNIVERSITY_DATABASE } from '../../data/universities';
import { PRESET_PERSONAS } from '../../data/presets';
import { pickTargetUniversities } from '../../../shared/logic/match.js';
import { ChanceRadar } from '../radar/ChanceRadar';
import { buildPoints, buildSectors, radarPool, tierCounts } from '../radar/model';
import { ChanceNumber, ChanceScale, FactorBars, RadarLegend, TierBadge } from '../radar/parts';
import { UniversityCrest } from '../ui/UniversityCrest';

const POOL = radarPool(UNIVERSITY_DATABASE, 'university');
const SECTORS = buildSectors(POOL);
const MAJORS: IntendedMajor[] = ['cs_ai', 'software_eng', 'data_science', 'robotics', 'business_finance', 'economics', 'medicine_bio', 'international_law', 'media_design', 'engineering', 'natural_sciences', 'humanities', 'education', 'linguistics'];
const BUDGETS: BudgetTier[] = ['grant_only', 'up_to_5k', 'up_to_15k', 'above_25k'];
/** Names people recognise, so the dial reads at a glance. Their position still comes from the model. */
const LANDMARKS = ['nu', 'kaist', 'aitu', 'eth', 'mit', 'kbtu', 'hkust', 'nus', 'kimep'];

/** The leftmost position of a slider means "this exam has not been taken". */
const SCALE = {
  gpa: { min: 2, max: 5, step: 0.1 },
  ielts: { min: 4, max: 9, step: 0.5 },
  sat: { min: 800, max: 1600, step: 10 },
  unt: { min: 40, max: 140, step: 1 },
};

interface SampleScores {
  gpa: number;
  ielts: number;
  sat: number;
  unt: number;
  major: IntendedMajor;
  budget: BudgetTier;
}

const INITIAL: SampleScores = { gpa: 4.6, ielts: 7, sat: 1450, unt: 110, major: 'cs_ai', budget: 'up_to_15k' };

/** A complete sample applicant for the shared model: the persona's defaults with the visitor's numbers on top. */
function sampleProfile(s: SampleScores): ApplicantProfile {
  return {
    ...PRESET_PERSONAS[0].profile,
    gpa: s.gpa,
    gpaScale: '5.0',
    hasIelts: s.ielts > SCALE.ielts.min,
    ieltsScore: s.ielts,
    hasSat: s.sat > SCALE.sat.min,
    satScore: s.sat,
    hasUnt: s.unt > SCALE.unt.min,
    untScore: s.unt,
    olympiadLevel: 'none',
    targetMajors: [s.major],
    targetRegions: ['kazakhstan', 'asia', 'europe', 'usa_canada'],
    budgetTier: s.budget,
    targetTrack: 'university',
    leadershipActivities: [],
    extracurriculars: ['volunteer', 'hackathon'],
  };
}

const Slider: React.FC<{ name: string; value: number; scale: { min: number; max: number; step: number }; shown: string; onChange: (v: number) => void }> = ({ name, value, scale, shown, onChange }) => {
  const id = useId();
  const pct = ((value - scale.min) / (scale.max - scale.min)) * 100;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted)]">{name}</span>
        <span className="min-w-[3rem] text-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums text-[var(--ink-strong)] bg-[rgb(59_116_251/0.16)] border border-[rgb(110_160_255/0.22)]">{shown}</span>
      </label>
      <input
        id={id}
        type="range"
        min={scale.min}
        max={scale.max}
        step={scale.step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={shown}
        className="ar-range -mt-0.5"
        style={{ ['--pct' as string]: `${pct}%` }}
      />
    </div>
  );
};

/**
 * The title page's first screen. The radar here is the real thing: every slider feeds the same `estimateChance`
 * the cabinet uses, so what a visitor sees moving is what they will get. It is a night sky in either theme.
 */
export const HeroSection: React.FC<{ onStart: () => void; onLogin: () => void }> = ({ onStart, onLogin }) => {
  const { t } = useI18n();
  const [scores, setScores] = useState<SampleScores>(INITIAL);
  const [chosen, setChosen] = useState<string | null>(null);
  const set = (patch: Partial<SampleScores>) => setScores((s) => ({ ...s, ...patch }));

  const profile = useMemo(() => sampleProfile(scores), [scores]);
  const points = useMemo(() => buildPoints(profile, POOL, SECTORS), [profile]);
  const counts = useMemo(() => tierCounts(points), [points]);
  const picks = useMemo(() => pickTargetUniversities(profile, POOL, { limit: 3 }), [profile]);
  const labelIds = useMemo(() => [...picks.map((p) => p.id), ...LANDMARKS.filter((id) => !picks.some((p) => p.id === id))], [picks]);

  // Until the visitor picks one, the route leads to the model's own Target pick.
  const autoId = picks.find((p) => p.tier === 'Target')?.id ?? picks[0]?.id ?? null;
  const selected = points.find((p) => p.id === (chosen ?? autoId)) ?? null;
  const uni = selected ? UNIVERSITY_BY_ID.get(selected.id) : undefined;

  const none = t('radar.none');

  return (
    <section id="top" className="dark relative -mt-16 pt-16 overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      <div className="ar-sky" aria-hidden />
      <div className="ar-stars" aria-hidden />
      <div className="ar-grid" aria-hidden />

      <div className="relative ar-wrap pt-8 sm:pt-12 lg:pt-14 pb-10 sm:pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] gap-x-10 xl:gap-x-16">
          {/* Offer */}
          <div className="min-w-0 lg:row-start-1 lg:pt-4">
            <p className="inline-flex max-w-full items-center gap-2.5 min-h-8 pl-2.5 pr-3.5 py-1 rounded-full ar-glass !rounded-full text-[12.5px] font-medium text-[var(--ink)] animate-fadeInUp">
              <span className="w-2 h-2 shrink-0 rounded-full bg-[var(--signal)] animate-pulse-dot" aria-hidden />
              <span className="truncate">{t('landing.badge')}</span>
            </p>
            <h1 className="mt-6 font-bold text-[clamp(2.25rem,10vw,4rem)] lg:text-[clamp(2.75rem,4.3vw,4.35rem)] leading-[1.04] tracking-[-0.035em] text-[var(--ink-strong)] [text-wrap:balance]">
              <span className="block animate-fadeInUp-delay-1">{t('landing.title1')}</span>{' '}
              <span className="block ar-gradient-text animate-fadeInUp-delay-2 pb-1">{t('landing.title2')}</span>
            </h1>
            <p className="mt-5 sm:mt-6 max-w-xl text-base sm:text-[17px] leading-relaxed text-[#b9c5de] animate-fadeInUp-delay-3">{t('landing.subtitle')}</p>
            <div className="mt-8 flex flex-col min-[440px]:flex-row gap-3 animate-fadeInUp-delay-4">
              <button type="button" onClick={onStart} className="ar-btn ar-btn-glow ar-btn-lg group">
                {t('landing.cta.quick')}
                <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />
              </button>
              <button type="button" onClick={onLogin} className="ar-btn ar-btn-secondary ar-btn-lg">
                {t('landing.cta.login')}
              </button>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[var(--muted)] animate-fadeInUp-delay-4">
              {[t('landing.hero.free'), t('landing.hero.quick'), t('landing.hero.detailed')].map((text) => (
                <li key={text} className="inline-flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full flex items-center justify-center bg-[rgb(15_168_138/0.18)] text-[var(--tier-safety)]">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>

          {/* The instrument */}
          <div className="min-w-0 mt-10 lg:mt-0 lg:row-start-1 lg:row-span-2 lg:col-start-2 animate-scaleIn">
            <div className="max-w-[660px] mx-auto">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-[var(--ink-strong)]">{t('landing.radar.title')}</h2>
                  <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                    {t('landing.radar.subtitle')}. {t('radar.hint')}.
                  </p>
                </div>
                <span className="hidden sm:inline-flex shrink-0 items-center gap-1.5 h-6 px-2.5 rounded-full text-[11px] font-medium text-[#9fdcff] bg-[rgb(52_188_251/0.1)] border border-[rgb(52_188_251/0.25)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] animate-pulse-dot" aria-hidden />
                  {t('landing.radar.live')}
                </span>
              </div>
              <ChanceRadar points={points} sectors={SECTORS} selectedId={selected?.id} onSelect={setChosen} labelIds={labelIds} sweep ariaLabel={t('landing.radar.aria')} className="mt-2" />
            </div>
          </div>

          {/* What the visitor can change: desktop puts it under the offer, next to the dial */}
          <div className="min-w-0 mt-6 lg:mt-10 lg:row-start-2 lg:self-end order-last lg:order-none">
            <div className="ar-glass p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ink-strong)]">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--signal)]" /> {t('radar.sample')}
                </h2>
                <p className="text-xs text-[var(--muted)]">{t('radar.try')}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 mt-3">
                <Slider name="GPA" value={scores.gpa} scale={SCALE.gpa} shown={`${scores.gpa.toFixed(1)}`} onChange={(gpa) => set({ gpa })} />
                <Slider name="IELTS" value={scores.ielts} scale={SCALE.ielts} shown={scores.ielts > SCALE.ielts.min ? scores.ielts.toFixed(1) : none} onChange={(ielts) => set({ ielts })} />
                <Slider name="SAT" value={scores.sat} scale={SCALE.sat} shown={scores.sat > SCALE.sat.min ? String(scores.sat) : none} onChange={(sat) => set({ sat })} />
                <Slider name={t('ЕНТ')} value={scores.unt} scale={SCALE.unt} shown={scores.unt > SCALE.unt.min ? String(scores.unt) : none} onChange={(unt) => set({ unt })} />
              </div>
              <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-3 mt-2">
                <label className="block min-w-0">
                  <span className="text-xs font-medium text-[var(--muted)] block mb-1.5">{t('radar.major')}</span>
                  <select value={scores.major} onChange={(e) => set({ major: e.target.value as IntendedMajor })} className="ar-input !min-h-11 !py-2 !text-[13px]">
                    {MAJORS.map((m) => (
                      <option key={m} value={m}>
                        {t(`quick.major.${m}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="text-xs font-medium text-[var(--muted)] block mb-1.5">{t('radar.budget')}</span>
                  <select value={scores.budget} onChange={(e) => set({ budget: e.target.value as BudgetTier })} className="ar-input !min-h-11 !py-2 !text-[13px]">
                    {BUDGETS.map((b) => (
                      <option key={b} value={b}>
                        {t(`quick.budget.${b}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* The readout: rings, the chosen university and what moved its estimate */}
          <div className="lg:col-span-2 lg:row-start-3 mt-6 lg:mt-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 sm:gap-4">
            <div className="ar-glass p-4 sm:p-5 xl:col-span-4 md:col-span-2">
              <RadarLegend counts={counts} />
            </div>
            {selected && uni && (
              <>
                <div className="ar-glass p-4 sm:p-5 xl:col-span-4 min-w-0" aria-live="polite" aria-atomic="true">
                  <div key={uni.id} className="flex items-start gap-3 animate-fadeIn">
                    <UniversityCrest uni={uni} size={44} rounded="rounded-xl" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--ink-strong)] truncate">{uni.name}</p>
                      <p className="text-xs text-[var(--muted)] truncate mt-0.5">
                        {uni.flag} {uni.city}, {uni.country}
                      </p>
                      <TierBadge tier={selected.tier} className="mt-2" />
                    </div>
                    <ChanceNumber value={selected.probability} className="text-[30px] shrink-0" />
                  </div>
                  <ChanceScale value={selected.probability} className="mt-3.5" />
                </div>
                <div className="ar-glass p-4 sm:p-5 xl:col-span-4 min-w-0">
                  <p className="text-xs font-semibold text-[var(--ink-strong)] mb-3">{t('uni.chanceFactors')}</p>
                  <FactorBars factors={selected.factors} limit={3} />
                </div>
              </>
            )}
          </div>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-[var(--muted)] max-w-3xl">{t('radar.disclaimer')}</p>
      </div>
    </section>
  );
};
