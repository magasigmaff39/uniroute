import React from 'react';
import { useTweenNumber } from '../../hooks/useTweenNumber';
import type { ChanceFactor, FitTier, University } from '../../types';
import { useI18n } from '../../i18n/I18nContext';
import { UniversityCrest } from '../ui/UniversityCrest';
import { SAFETY_FROM, TARGET_FROM } from './model';

const TIER_BADGE: Record<FitTier, string> = {
  Safety: 'ar-badge-green',
  Target: 'ar-badge-blue',
  Dream: 'ar-badge-dream',
};

export const TierBadge: React.FC<{ tier: FitTier; className?: string }> = ({ tier, className = '' }) => {
  const { t } = useI18n();
  return (
    <span className={`ar-badge ${TIER_BADGE[tier]} ${className}`}>
      <span aria-hidden className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'currentColor' }} />
      {t(`uni.tier.${tier}`)}
    </span>
  );
};

/**
 * The chance on one continuous scale (orchid → azure → teal) with the model's tier limits marked, and a glowing
 * marker at the estimate. Reads the same on every card, so 58 % visibly sits just under the Safety limit.
 */
export const ChanceScale: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={className} aria-hidden>
      <div className="relative h-3.5 flex items-center">
        <div
          className="absolute inset-x-0 h-1.5 rounded-full opacity-90"
          style={{ background: `linear-gradient(90deg, var(--tier-dream) 0%, var(--tier-dream) ${TARGET_FROM - 6}%, var(--tier-target) ${TARGET_FROM + 6}%, var(--tier-target) ${SAFETY_FROM - 6}%, var(--tier-safety) ${SAFETY_FROM + 6}%, var(--tier-safety) 100%)` }}
        />
        <span className="absolute top-1/2 w-0.5 h-1.5 -translate-y-1/2 bg-[var(--surface-raised)]" style={{ left: `${TARGET_FROM}%` }} />
        <span className="absolute top-1/2 w-0.5 h-1.5 -translate-y-1/2 bg-[var(--surface-raised)]" style={{ left: `${SAFETY_FROM}%` }} />
        <span
          className="absolute top-1/2 w-3.5 h-3.5 -ml-[7px] -translate-y-1/2 rounded-full bg-white border-[3px] transition-[left,border-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ left: `${v}%`, borderColor: v >= SAFETY_FROM ? 'var(--tier-safety)' : v >= TARGET_FROM ? 'var(--tier-target)' : 'var(--tier-dream)', boxShadow: '0 0 0 3px rgb(255 255 255 / 0.12), 0 2px 8px rgb(0 0 0 / 0.35)' }}
        />
      </div>
      <div className="relative h-4 mt-0.5 text-[10px] leading-4 font-medium text-[var(--muted)] tabular-nums">
        <span className="absolute -translate-x-1/2" style={{ left: `${TARGET_FROM}%` }}>
          {TARGET_FROM}%
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: `${SAFETY_FROM}%` }}>
          {SAFETY_FROM}%
        </span>
      </div>
    </div>
  );
};

/** The factors of the estimate as signed bars, strongest first: teal pushes the chance up, orchid pulls it down. */
export const FactorBars: React.FC<{ factors: ChanceFactor[]; limit?: number }> = ({ factors, limit = 4 }) => {
  const { t } = useI18n();
  const top = [...factors].sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact)).slice(0, limit);
  const max = Math.max(...top.map((f) => Math.abs(f.impact)), 1);
  return (
    <ul className="space-y-2">
      {top.map((f, i) => (
        <li key={`${f.label}-${i}`} className="grid grid-cols-[5.5rem_1fr_2.25rem] items-center gap-2.5 text-xs" title={f.note}>
          <span className="truncate text-[var(--muted)]">{t(f.label)}</span>
          <span className="h-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] overflow-hidden">
            <span
              className="block h-full rounded-full transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                width: `${(Math.abs(f.impact) / max) * 100}%`,
                background:
                  f.impact >= 0
                    ? 'linear-gradient(90deg, color-mix(in srgb, var(--tier-safety) 45%, transparent), var(--tier-safety))'
                    : 'linear-gradient(90deg, color-mix(in srgb, var(--tier-dream) 45%, transparent), var(--tier-dream))',
              }}
            />
          </span>
          <span className="text-right font-semibold tabular-nums text-[var(--ink-strong)]">
            {f.impact > 0 ? '+' : '−'}
            {Math.abs(f.impact)}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** The estimate as a big number that counts to its new value. */
export const ChanceNumber: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => {
  const shown = useTweenNumber(value);
  return (
    <p className={`font-display leading-none font-semibold tabular-nums text-[var(--ink-strong)] ${className}`}>
      <span className="text-[0.6em] align-[0.15em] mr-0.5 text-[var(--muted)]">~</span>
      {shown}
      <span className="text-[0.55em] align-[0.6em] ml-0.5 text-[var(--muted)]">%</span>
    </p>
  );
};

/** What the route points at: the university, the estimate on its scale and what moved it most. */
export const RadarReadout: React.FC<{ uni: University; probability: number; tier: FitTier; factors: ChanceFactor[]; children?: React.ReactNode }> = ({ uni, probability, tier, factors, children }) => {
  const { t } = useI18n();
  return (
    <div className="min-w-0" aria-live="polite" aria-atomic="true">
      <div key={uni.id} className="flex items-start gap-3 animate-fadeIn">
        <UniversityCrest uni={uni} size={44} rounded="rounded-xl" />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold text-[var(--ink-strong)] leading-snug line-clamp-2">{uni.name}</p>
          <p className="text-xs text-[var(--muted)] truncate mt-0.5">
            {uni.flag} {uni.city}, {uni.country}
          </p>
        </div>
        <ChanceNumber value={probability} className="text-[32px] shrink-0" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 mt-3.5">
        <TierBadge tier={tier} />
        <span className="text-[11px] text-[var(--muted)]">{t('quick.result.accuracy')}</span>
      </div>
      <ChanceScale value={probability} className="mt-3" />
      <div className="mt-3">
        <FactorBars factors={factors} />
      </div>
      {children}
    </div>
  );
};

const LegendCount: React.FC<{ value: number }> = ({ value }) => {
  const shown = useTweenNumber(value, 500);
  return <span className="font-display text-xl font-semibold leading-none tabular-nums text-[var(--ink-strong)]">{shown}</span>;
};

/** The three rings with their limits and how many universities sit on each right now. */
export const RadarLegend: React.FC<{ counts: Record<FitTier, number>; className?: string }> = ({ counts, className = '' }) => {
  const { t } = useI18n();
  const rows: { tier: FitTier; key: string }[] = [
    { tier: 'Safety', key: 'safety' },
    { tier: 'Target', key: 'target' },
    { tier: 'Dream', key: 'reach' },
  ];
  return (
    <ul className={`grid grid-cols-3 gap-2 ${className}`}>
      {rows.map(({ tier, key }) => (
        <li key={tier} className="min-w-0 rounded-xl px-2.5 sm:px-3 py-2.5 border border-[var(--line)] bg-[color-mix(in_srgb,var(--ink)_3%,transparent)]">
          <span className="flex items-center gap-2">
            <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: `var(--tier-${tier.toLowerCase()})`, boxShadow: `0 0 10px var(--tier-${tier.toLowerCase()})` }} />
            <LegendCount value={counts[tier]} />
          </span>
          <span className="block text-[11px] sm:text-xs text-[var(--ink)] mt-1.5 leading-tight [overflow-wrap:anywhere] hyphens-auto">{t(`landing.radar.tier.${key}`)}</span>
          <span className="block text-[10px] text-[var(--muted)] mt-0.5 tabular-nums">{t(`landing.radar.range.${key}`)}</span>
        </li>
      ))}
    </ul>
  );
};

/** Readiness across the four axes of the diagnostic as a glowing polygon: the shape shows the imbalance at a glance. */
export const ReadinessChart: React.FC<{ axes: { label: string; value: number }[]; overall: number; caption?: string; className?: string }> = ({ axes, overall, caption, className = '' }) => {
  const size = 340;
  const c = size / 2;
  const R = 92;
  const gid = React.useId().replace(/:/g, '');
  const at = (i: number, r: number) => {
    const a = (i / axes.length) * Math.PI * 2 - Math.PI / 2;
    return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
  };
  const poly = axes.map((ax, i) => at(i, (Math.max(4, Math.min(100, ax.value)) / 100) * R));
  const d = (points: { x: number; y: number }[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + 'Z';
  const shown = useTweenNumber(overall, 900);
  return (
    <figure className={`relative w-full max-w-[340px] mx-auto ${className}`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-auto" role="img" aria-label={axes.map((a) => `${a.label} ${Math.round(a.value)}%`).join(', ')}>
        <defs>
          <linearGradient id={`${gid}-fill`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34bcfb" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#3b74fb" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id={`${gid}-stroke`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34bcfb" />
            <stop offset="100%" stopColor="#3b74fb" />
          </linearGradient>
          <filter id={`${gid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        {[25, 50, 75, 100].map((v) => (
          <path key={v} d={d(axes.map((_, i) => at(i, (v / 100) * R)))} fill={v === 100 ? 'color-mix(in srgb, var(--brand) 4%, transparent)' : 'none'} stroke="var(--line-strong)" strokeOpacity={v === 100 ? 1 : 0.7} strokeWidth={1} strokeDasharray={v === 100 ? undefined : '2 4'} />
        ))}
        {axes.map((_, i) => {
          const p = at(i, R);
          return <line key={i} x1={c} y1={c} x2={p.x} y2={p.y} stroke="var(--line-strong)" strokeOpacity="0.7" strokeWidth={1} />;
        })}
        <g className="animate-scaleIn" style={{ transformOrigin: `${c}px ${c}px` }}>
          <path d={d(poly)} fill="none" stroke="#34bcfb" strokeOpacity="0.5" strokeWidth={6} filter={`url(#${gid}-glow)`} />
          <path d={d(poly)} fill={`url(#${gid}-fill)`} stroke={`url(#${gid}-stroke)`} strokeWidth={2} strokeLinejoin="round" />
          {poly.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={4.5} fill="#fff" stroke="#3b74fb" strokeWidth={2.5} />
          ))}
        </g>
        {axes.map((ax, i) => {
          const p = at(i, R + 26);
          const side = Math.abs(p.x - c) < 6 ? 'middle' : p.x > c ? 'end' : 'start';
          const x = side === 'middle' ? c : side === 'end' ? size - 2 : 2;
          return (
            <text key={ax.label} x={x} y={p.y} textAnchor={side} fill="var(--muted)" style={{ fontSize: 12 }}>
              <tspan x={x} dy={side === 'middle' ? (p.y < c ? -8 : 2) : -4}>
                {ax.label}
              </tspan>
              <tspan x={x} dy={15} fill="var(--ink-strong)" style={{ fontWeight: 650 }}>
                {Math.round(ax.value)}%
              </tspan>
            </text>
          );
        })}
      </svg>
      <figcaption className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="px-2.5 py-1 rounded-xl bg-[var(--surface-raised)]/85 text-center shadow-sm">
          <span className="block font-display text-[26px] font-semibold leading-none tabular-nums text-[var(--ink-strong)]">{shown}</span>
          {caption && <span className="block ar-micro text-[var(--muted)] mt-1">{caption}</span>}
        </span>
      </figcaption>
    </figure>
  );
};
