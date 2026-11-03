import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useInView } from '../../hooks/useReveal';
import { CENTER, RIM, RING_SAFETY, RING_TARGET, SAFETY_FROM, TARGET_FROM, VIEW, arcPath, polar, routePath, type RadarPoint, type RadarSector } from './model';

interface ChanceRadarProps {
  points: RadarPoint[];
  sectors: RadarSector[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Universities that always carry a tag and take keyboard focus (picks, the applicant's own list). */
  labelIds?: string[];
  /** Universities filtered out elsewhere on the page: they stay on the dial, faded. */
  dimIds?: Set<string>;
  /** The turning beam. Never runs for reduced motion or off-screen. */
  sweep?: boolean;
  ariaLabel: string;
  className?: string;
}

const prefersReducedMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const TIERS = ['safety', 'target', 'dream'] as const;

/** Keeps the tags of one side apart vertically (they move with the numbers, so this runs on every change). */
function spreadLabels(items: { id: string; y: number }[], gap: number) {
  const sorted = [...items].sort((a, b) => a.y - b.y);
  const placed = new Map<string, number>();
  let last = -Infinity;
  for (const it of sorted) {
    const y = Math.max(it.y, last + gap);
    placed.set(it.id, y - it.y);
    last = y;
  }
  return placed;
}

/**
 * The dial: the applicant in the centre, each university on its bearing (sector = region) at a distance set by the
 * estimated chance. Geometry is drawn in chart units; marks are sized in screen pixels through `k`, so the chart scales
 * while dots and text keep their size. University tags are HTML pills placed in percent, so they stay crisp and glide
 * with their dots. Must sit inside a `.dark` scope: it is a night instrument in either theme.
 */
export const ChanceRadar: React.FC<ChanceRadarProps> = ({ points, sectors, selectedId, onSelect, labelIds = [], dimIds, sweep = false, ariaLabel, className = '' }) => {
  const { t } = useI18n();
  const uid = useId().replace(/:/g, '');
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const inView = useInView(boxRef);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [phase, setPhase] = useState<'idle' | 'revealing' | 'settled'>(reduced ? 'settled' : 'idle');

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 560);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // First time on screen: the universities fly out from the centre, then the route draws itself.
  useEffect(() => {
    if (phase !== 'idle' || !inView) return;
    const raf = requestAnimationFrame(() => setPhase('revealing'));
    return () => cancelAnimationFrame(raf);
  }, [phase, inView]);
  useEffect(() => {
    if (phase !== 'revealing') return;
    const id = window.setTimeout(() => setPhase('settled'), 1500);
    return () => window.clearTimeout(id);
  }, [phase]);

  const k = VIEW / Math.max(240, width);
  const px = width / VIEW;
  const compact = width < 440;
  const out = phase !== 'idle';
  const animated = !reduced;
  const paused = userPaused || !inView;

  const shownLabels = useMemo(() => {
    const set = new Set(labelIds.slice(0, compact ? 5 : 10));
    if (selectedId) set.add(selectedId);
    if (hovered) set.add(hovered);
    return set;
  }, [labelIds, selectedId, hovered, compact]);

  // A tag points away from the centre unless it would be cut off at the edge of the chart.
  const labelLayout = useMemo(() => {
    const labelled = points.filter((p) => shownLabels.has(p.id) && !dimIds?.has(p.id));
    const onRight = new Set<string>();
    const charW = compact ? 6.1 : 6.6;
    for (const p of labelled) {
      const tagW = (p.uni.shortName.length + 4) * charW + 26;
      const x = p.x * px;
      const fitsRight = x + 14 + tagW < width;
      const fitsLeft = x - 14 - tagW > 0;
      if (p.x >= CENTER ? fitsRight || !fitsLeft : !fitsLeft && fitsRight) onRight.add(p.id);
    }
    const gap = compact ? 21 : 23;
    const toPx = (p: RadarPoint) => ({ id: p.id, y: p.y * px });
    return {
      labelled,
      onRight,
      right: spreadLabels(labelled.filter((p) => onRight.has(p.id)).map(toPx), gap),
      left: spreadLabels(labelled.filter((p) => !onRight.has(p.id)).map(toPx), gap),
    };
  }, [points, shownLabels, dimIds, px, width, compact]);

  const selected = selectedId ? points.find((p) => p.id === selectedId) : undefined;
  const route = selected ? routePath(selected.x, selected.y) : '';
  const routeStyle = { d: `path("${route}")` } as React.CSSProperties;
  const keyIds = new Set(labelIds);
  const pingDelay = (angle: number) => `calc(var(--radar-period) * ${(-(1 - angle / 360)).toFixed(4)})`;

  return (
    <div ref={boxRef} className={`radar-screen relative aspect-square w-full select-none ${className}`} data-paused={paused} data-revealing={phase === 'revealing'} data-phase={phase}>
      {/* The glow the instrument sits in */}
      <div className="absolute inset-[4%] rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgb(59 116 251 / 0.22) 0%, rgb(14 162 236 / 0.08) 45%, transparent 70%)' }} aria-hidden />

      {/* The dial: zones, rings, bearings, the bezel and region captions */}
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id={`${uid}-disc`}>
            <stop offset="0%" stopColor="#1a2c63" stopOpacity="0.55" />
            <stop offset="70%" stopColor="#0d1638" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0a1230" stopOpacity="0.2" />
          </radialGradient>
          <radialGradient id={`${uid}-safe`}>
            <stop offset="0%" stopColor="var(--tier-safety)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--tier-safety)" stopOpacity="0.05" />
          </radialGradient>
          <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#72d3ff" stopOpacity="0.9" />
            <stop offset="50%" stopColor="#3b74fb" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#72d3ff" stopOpacity="0.8" />
          </linearGradient>
          {sectors.map((s) => {
            const mid = (s.from + s.to) / 2;
            const flip = mid > 90 && mid < 270;
            return <path key={s.region} id={`${uid}-arc-${s.region}`} d={arcPath(RIM + (flip ? 30 : 20) * k, s.from, s.to)} />;
          })}
        </defs>

        <circle cx={CENTER} cy={CENTER} r={RIM} fill={`url(#${uid}-disc)`} />
        <circle cx={CENTER} cy={CENTER} r={(RIM + RING_TARGET) / 2} fill="none" stroke="var(--tier-dream)" strokeOpacity="0.06" strokeWidth={RIM - RING_TARGET} />
        <circle cx={CENTER} cy={CENTER} r={(RING_TARGET + RING_SAFETY) / 2} fill="none" stroke="var(--tier-target)" strokeOpacity="0.085" strokeWidth={RING_TARGET - RING_SAFETY} />
        <circle cx={CENTER} cy={CENTER} r={RING_SAFETY} fill={`url(#${uid}-safe)`} />

        {/* Spokes every 30° and the crosshair */}
        {Array.from({ length: 12 }, (_, i) => i * 30).map((a) => {
          const p0 = polar(RING_SAFETY * 0.28, a);
          const p1 = polar(RIM, a);
          return <line key={a} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#8fb4ff" strokeOpacity={a % 90 === 0 ? 0.13 : 0.06} strokeWidth={k} />;
        })}

        {[RING_SAFETY, RING_TARGET].map((r) => (
          <circle key={r} cx={CENTER} cy={CENTER} r={r} fill="none" stroke="#9fc0ff" strokeOpacity="0.22" strokeWidth={k} strokeDasharray={`${3 * k} ${5 * k}`} />
        ))}
        <circle cx={CENTER} cy={CENTER} r={RIM} fill="none" stroke={`url(#${uid}-rim)`} strokeWidth={1.6 * k} />

        {TICKS.map((a) => {
          const major = a % 30 === 0;
          const p0 = polar(RIM, a);
          const p1 = polar(RIM - (major ? 11 : 5) * k, a);
          return <line key={a} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#b7d4ff" strokeOpacity={major ? 0.55 : 0.22} strokeWidth={k} />;
        })}

        {/* The bezel: one bright segment per region */}
        {sectors.map((s) => (
          <path key={s.region} d={arcPath(RIM + 9 * k, s.from + 1, s.to - 1)} fill="none" stroke="#7cc8ff" strokeOpacity="0.38" strokeWidth={2.5 * k} strokeLinecap="round" />
        ))}

        {sectors.map((s) => (
          <text key={s.region} fill="#a9b8d6" style={{ fontSize: (compact ? 8.5 : 9.5) * k, letterSpacing: `${0.14 * (compact ? 8.5 : 9.5) * k}px`, fontWeight: 600, fontFamily: 'var(--font-sans)' }}>
            <textPath href={`#${uid}-arc-${s.region}`} startOffset="50%" textAnchor="middle">
              {t(`region.${s.region}`).toUpperCase()} · {s.count}
            </textPath>
          </text>
        ))}

        {[
          { r: RING_SAFETY, v: SAFETY_FROM },
          { r: RING_TARGET, v: TARGET_FROM },
        ].map(({ r, v }) => (
          <text key={v} className="radar-label" x={CENTER + 5 * k} y={CENTER - r} dy={-4 * k} fill="#9fb2d6" style={{ fontSize: 9.5 * k, strokeWidth: 4 * k, fontWeight: 600, fontFamily: 'var(--font-sans)' }}>
            {v}%
          </text>
        ))}
      </svg>

      {/* The beam */}
      {sweep && animated && <div className="radar-sweep absolute rounded-full pointer-events-none" style={{ inset: `${((CENTER - RIM) / VIEW) * 100}%` }} aria-hidden />}

      {/* What is plotted */}
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 w-full h-full" role="group" aria-label={ariaLabel}>
        <defs>
          {TIERS.map((tier) => (
            <radialGradient key={tier} id={`${uid}-halo-${tier}`}>
              <stop offset="0%" stopColor={`var(--tier-${tier})`} stopOpacity="0.6" />
              <stop offset="100%" stopColor={`var(--tier-${tier})`} stopOpacity="0" />
            </radialGradient>
          ))}
          <radialGradient id={`${uid}-halo-route`}>
            <stop offset="0%" stopColor="#bdeaff" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#34bcfb" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-core`}>
            <stop offset="0%" stopColor="#1d3a8a" />
            <stop offset="100%" stopColor="#0b1430" />
          </radialGradient>
          {selected && (
            <linearGradient id={`${uid}-route`} gradientUnits="userSpaceOnUse" x1={CENTER} y1={CENTER} x2={selected.x} y2={selected.y}>
              <stop offset="0%" stopColor="#3b74fb" />
              <stop offset="55%" stopColor="#34bcfb" />
              <stop offset="100%" stopColor="#e6f7ff" />
            </linearGradient>
          )}
          <filter id={`${uid}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={5 * k} />
          </filter>
        </defs>

        {selected && phase === 'settled' && (
          <g key={selected.id} pointerEvents="none">
            <path d={route} fill="none" stroke="#34bcfb" strokeOpacity="0.5" strokeWidth={7 * k} strokeLinecap="round" filter={`url(#${uid}-glow)`} className="radar-route-glow" style={routeStyle} />
            <path d={route} pathLength={1} fill="none" stroke={`url(#${uid}-route)`} strokeWidth={2.6 * k} strokeLinecap="round" className="radar-route" style={routeStyle} />
            {animated && (
              <>
                <path d={route} fill="none" stroke="#f0faff" strokeOpacity="0.85" strokeWidth={1.3 * k} strokeLinecap="round" strokeDasharray={`${2 * k} ${10 * k}`} className="radar-route-flow" style={{ ...routeStyle, ['--flow' as string]: `${-12 * k}px` }} />
                <g>
                  <circle r={9 * k} fill={`url(#${uid}-halo-route)`} />
                  <circle r={2.8 * k} fill="#ffffff" />
                  <animateMotion dur="2.8s" begin="1.2s" repeatCount="indefinite" path={route} calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.25 1" />
                </g>
              </>
            )}
          </g>
        )}

        {points.map((p, i) => {
          const labelled = shownLabels.has(p.id);
          const key = keyIds.has(p.id);
          const isSelected = p.id === selectedId;
          const dim = dimIds?.has(p.id);
          const tier = p.tier.toLowerCase();
          const tone = `var(--tier-${tier})`;
          const focusable = Boolean(onSelect) && (key || isSelected);
          const r = (labelled ? 4.4 : 3.1) * k;
          return (
            <g
              key={p.id}
              className="radar-node"
              style={{ transform: out ? `translate(${p.x}px, ${p.y}px)` : `translate(${CENTER}px, ${CENTER}px)`, opacity: out ? (dim ? 0.16 : 1) : 0, ['--i' as string]: i, cursor: onSelect ? 'pointer' : undefined }}
              role={focusable ? 'button' : undefined}
              tabIndex={focusable ? 0 : undefined}
              aria-label={focusable ? t('radar.node', { name: p.uni.shortName, n: p.probability, tier: t(`uni.tier.${p.tier}`) }) : undefined}
              aria-pressed={focusable ? isSelected : undefined}
              onClick={onSelect ? () => onSelect(p.id) : undefined}
              onKeyDown={
                focusable
                  ? (e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelect?.(p.id);
                      }
                    }
                  : undefined
              }
              onMouseEnter={() => setHovered(p.id)}
              onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
            >
              <circle r={(key ? 20 : 12) * k} fill="transparent" />
              <circle className="radar-focus" r={14 * k} fill="none" stroke="var(--accent)" strokeWidth={2 * k} />
              <circle r={(labelled ? 14 : 9) * k} fill={`url(#${uid}-halo-${tier})`} />
              {sweep && animated && key && !dim && <circle className="radar-ping" r={6 * k} fill="none" stroke={tone} strokeWidth={1.4 * k} style={{ animationDelay: pingDelay(p.angle) }} />}
              {isSelected ? (
                <>
                  <circle r={18 * k} fill={`url(#${uid}-halo-route)`} opacity="0.55" className={phase === 'settled' ? 'radar-route-end' : undefined} />
                  <circle r={12.5 * k} fill="none" stroke="#9fdcff" strokeWidth={1.4 * k} strokeDasharray={`${4.5 * k} ${4.2 * k}`} className="radar-reticle" />
                  <circle r={5.4 * k} fill="#ffffff" stroke={tone} strokeWidth={2 * k} className={phase === 'settled' ? 'radar-route-end' : undefined} />
                </>
              ) : (
                <circle className="radar-dot-mark" r={r} fill={tone} stroke={labelled ? 'rgb(255 255 255 / 0.85)' : 'none'} strokeWidth={1.2 * k} style={{ ['--r-hover' as string]: `${r * 1.5}px` }} />
              )}
            </g>
          );
        })}

        {/* The applicant: a glowing core with ripples */}
        <g aria-hidden pointerEvents="none">
          {animated && (
            <>
              <circle className="radar-ripple" cx={CENTER} cy={CENTER} r={(compact ? 20 : 26) * k} fill="none" stroke="#5cc8ff" strokeWidth={1.2 * k} />
              <circle className="radar-ripple" cx={CENTER} cy={CENTER} r={(compact ? 20 : 26) * k} fill="none" stroke="#5cc8ff" strokeWidth={1.2 * k} style={{ animationDelay: '1.8s' }} />
            </>
          )}
          <circle cx={CENTER} cy={CENTER} r={(compact ? 20 : 26) * k} fill={`url(#${uid}-core)`} stroke="#6ec9ff" strokeOpacity="0.8" strokeWidth={1.5 * k} />
          <image href="/brand/uniroute-mark.png" x={CENTER - (compact ? 13 : 17) * k} y={CENTER - ((compact ? 26 : 34) * k * 406) / 720 / 2} width={(compact ? 26 : 34) * k} height={((compact ? 26 : 34) * k * 406) / 720} />
        </g>
      </svg>

      {/* University tags */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden>
        {labelLayout.labelled.map((p) => {
          const right = labelLayout.onRight.has(p.id);
          const dy = (right ? labelLayout.right : labelLayout.left).get(p.id) ?? 0;
          const isSelected = p.id === selectedId;
          return (
            <span
              key={p.id}
              className="radar-pill"
              data-selected={isSelected}
              style={{
                left: `${(p.x / VIEW) * 100}%`,
                top: `${(p.y / VIEW) * 100}%`,
                transform: right ? `translate(14px, calc(-50% + ${dy}px))` : `translate(calc(-100% - 14px), calc(-50% + ${dy}px))`,
                fontSize: compact ? 10 : undefined,
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: `var(--tier-${p.tier.toLowerCase()})`, boxShadow: `0 0 6px var(--tier-${p.tier.toLowerCase()})` }} />
              {p.uni.shortName}
              <span className="tabular-nums" style={{ color: isSelected ? '#9fdcff' : `color-mix(in srgb, var(--tier-${p.tier.toLowerCase()}) 70%, white)` }}>
                {p.probability}%
              </span>
            </span>
          );
        })}
      </div>

      {sweep && animated && (
        <button
          type="button"
          onClick={() => setUserPaused((v) => !v)}
          aria-pressed={userPaused}
          aria-label={t(userPaused ? 'radar.play' : 'radar.pause')}
          title={t(userPaused ? 'radar.play' : 'radar.pause')}
          className="absolute right-1 bottom-1 w-9 h-9 rounded-full flex items-center justify-center text-[#b9cbec] bg-[rgb(10_16_36/0.6)] border border-[rgb(148_175_230/0.2)] backdrop-blur-sm hover:text-white hover:border-[rgb(148_200_255/0.5)] transition-colors"
        >
          {userPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
};
