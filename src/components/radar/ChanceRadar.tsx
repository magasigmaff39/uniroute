import { uniShort } from '../../utils/uniName';
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useInView } from '../../hooks/useReveal';
import { UniversityCrest } from '../ui/UniversityCrest';
import { BrandMark, MARK_H, MARK_W } from '../ui/Brand';
import { CENTER, RIM, RING_SAFETY, RING_TARGET, SAFETY_FROM, TARGET_FROM, VIEW, arcPath, polar, routePath, type RadarPoint, type RadarSector } from './model';

interface ChanceRadarProps {
  points: RadarPoint[];
  sectors: RadarSector[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Universities shown with their emblem, in order of importance (picks, the applicant's own list, landmarks). */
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

interface Crest {
  p: RadarPoint;
  size: number;
  caption: boolean;
  align: 'center' | 'start' | 'end';
}

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box, pad: number) => a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

/**
 * Which universities wear their emblem: the selected one first, then the key list in order. One that would sit on an
 * emblem already placed (or on the applicant in the centre) stays a plain dot, so the dial never turns into a pile.
 */
function placeCrests(points: RadarPoint[], ids: string[], selectedId: string | null | undefined, width: number, compact: boolean, dimIds?: Set<string>): Crest[] {
  const px = width / VIEW;
  const byId = new Map(points.map((p) => [p.id, p]));
  const base = compact ? 26 : 32;
  const big = compact ? 36 : 44;
  const max = compact ? 6 : 10;
  const core = (compact ? 16 : 20) + 4;
  const placed: Box[] = [{ x0: width / 2 - core, x1: width / 2 + core, y0: width / 2 - core, y1: width / 2 + core }];
  const crests: Crest[] = [];
  const order = [...new Set([selectedId, ...ids].filter((id): id is string => Boolean(id)))];
  for (const id of order) {
    if (crests.length >= max) break;
    const p = byId.get(id);
    if (!p) continue;
    const isSelected = id === selectedId;
    if (!isSelected && dimIds?.has(id)) continue;
    const size = isSelected ? big : base;
    const caption = isSelected || !compact;
    const captionW = caption ? (uniShort(p.uni).length + String(p.probability).length + 2) * (isSelected ? 6.6 : 6.1) + 4 : 0;
    const x = p.x * px;
    const y = p.y * px;
    const half = Math.max(size, captionW) / 2;
    const box = { x0: x - half, x1: x + half, y0: y - size / 2, y1: y + size / 2 + (caption ? (isSelected ? 24 : 19) : 0) };
    if (!isSelected && placed.some((b) => overlaps(box, b, 3))) continue;
    placed.push(box);
    crests.push({ p, size, caption, align: captionW / 2 > x ? 'start' : captionW / 2 > width - x ? 'end' : 'center' });
  }
  return crests;
}

/**
 * The dial: the applicant in the centre, each university on its bearing (sector = region) at a distance set by the
 * estimated chance. Geometry is drawn in chart units; marks are sized in screen pixels through `k`, so the chart scales
 * while dots and text keep their size. Key universities carry their emblem (HTML, placed in percent, so it stays crisp
 * and glides with the numbers); the rest are fine dots. Must sit inside a `.dark` scope: it is a night instrument.
 */
export const ChanceRadar: React.FC<ChanceRadarProps> = ({ points, sectors, selectedId, onSelect, labelIds = [], dimIds, sweep = false, ariaLabel, className = '' }) => {
  const { t } = useI18n();
  const uid = useId().replace(/:/g, '');
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const inView = useInView(boxRef);
  const [userPaused, setUserPaused] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [phase, setPhase] = useState<'idle' | 'revealing' | 'settled'>(reduced ? 'settled' : 'idle');

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth || 520);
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
  const coreR = compact ? 16 : 20;
  const logoH = compact ? 17 : 22;
  const logoW = (logoH * MARK_W) / MARK_H;

  const crests = useMemo(() => placeCrests(points, labelIds, selectedId, width, compact, dimIds), [points, labelIds, selectedId, width, compact, dimIds]);
  const selected = selectedId ? points.find((p) => p.id === selectedId) : undefined;
  const route = selected ? routePath(selected.x, selected.y) : '';
  const routeStyle = { d: `path("${route}")` } as React.CSSProperties;

  // Sector borders sit halfway between neighbouring regions.
  const borders = sectors.map((s, i) => {
    const prev = sectors[(i - 1 + sectors.length) % sectors.length];
    const prevEnd = i === 0 ? prev.to - 360 : prev.to;
    return (prevEnd + s.from) / 2;
  });

  // A tag for the hovered university, unless its emblem already carries a caption.
  const hoverPoint = hovered ? points.find((p) => p.id === hovered) : undefined;
  const hoverCrest = hoverPoint ? crests.find((c) => c.p.id === hoverPoint.id) : undefined;
  const pill = hoverPoint && !hoverCrest?.caption ? { p: hoverPoint, offset: hoverCrest ? hoverCrest.size / 2 : 4 } : null;
  const pillBelow = pill ? pill.p.y * px - pill.offset < 40 : false;

  return (
    <div ref={boxRef} className={`radar-screen relative aspect-square w-full select-none ${className}`} data-paused={paused} data-revealing={phase === 'revealing'} data-phase={phase}>
      <div className="absolute inset-[8%] rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgb(130 150 215 / 0.09) 0%, transparent 70%)' }} aria-hidden />

      {/* The dial: tier zones, the two limits, region borders, a fine bezel and the region captions */}
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 w-full h-full overflow-visible" aria-hidden>
        <defs>
          <radialGradient id={`${uid}-safe`}>
            <stop offset="0%" stopColor="var(--tier-safety)" stopOpacity="0.14" />
            <stop offset="100%" stopColor="var(--tier-safety)" stopOpacity="0.04" />
          </radialGradient>
          {sectors.map((s) => {
            const mid = (s.from + s.to) / 2;
            const flip = mid > 90 && mid < 270;
            return <path key={s.region} id={`${uid}-arc-${s.region}`} d={arcPath(RIM + (flip ? 28 : 18) * k, s.from, s.to)} />;
          })}
        </defs>

        <circle cx={CENTER} cy={CENTER} r={RIM} fill="rgb(255 255 255 / 0.012)" />
        <circle cx={CENTER} cy={CENTER} r={(RIM + RING_TARGET) / 2} fill="none" stroke="var(--tier-dream)" strokeOpacity="0.035" strokeWidth={RIM - RING_TARGET} />
        <circle cx={CENTER} cy={CENTER} r={(RING_TARGET + RING_SAFETY) / 2} fill="none" stroke="var(--tier-target)" strokeOpacity="0.055" strokeWidth={RING_TARGET - RING_SAFETY} />
        <circle cx={CENTER} cy={CENTER} r={RING_SAFETY} fill={`url(#${uid}-safe)`} />

        {borders.map((a) => {
          const p0 = polar(RING_SAFETY * 0.32, a);
          const p1 = polar(RIM, a);
          return <line key={a} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#ffffff" strokeOpacity="0.07" strokeWidth={k} />;
        })}

        <circle cx={CENTER} cy={CENTER} r={RING_SAFETY} fill="none" stroke="var(--tier-safety)" strokeOpacity="0.5" strokeWidth={k} />
        <circle cx={CENTER} cy={CENTER} r={RING_TARGET} fill="none" stroke="var(--tier-target)" strokeOpacity="0.45" strokeWidth={k} />
        <circle cx={CENTER} cy={CENTER} r={RIM} fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth={k} />

        {TICKS.map((a) => {
          const p0 = polar(RIM + 2 * k, a);
          const p1 = polar(RIM + (a % 30 === 0 ? 7 : 4.5) * k, a);
          return <line key={a} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#ffffff" strokeOpacity={a % 30 === 0 ? 0.26 : 0.11} strokeWidth={k} />;
        })}

        {sectors.map((s) => (
          <text key={s.region} fill="#8d94a6" style={{ fontSize: (compact ? 8.5 : 9.5) * k, letterSpacing: `${0.18 * (compact ? 8.5 : 9.5) * k}px`, fontWeight: 500, fontFamily: 'var(--font-sans)' }}>
            <textPath href={`#${uid}-arc-${s.region}`} startOffset="50%" textAnchor="middle">
              {t(`region.${s.region}`).toUpperCase()} · {s.count}
            </textPath>
          </text>
        ))}

        {[
          { r: RING_SAFETY, v: SAFETY_FROM, tone: 'var(--tier-safety)' },
          { r: RING_TARGET, v: TARGET_FROM, tone: 'var(--tier-target)' },
        ].map(({ r, v, tone }) => (
          <text key={v} className="radar-label" x={CENTER + 5 * k} y={CENTER - r} dy={-4 * k} fill={tone} style={{ fontSize: 9.5 * k, strokeWidth: 4 * k, fontWeight: 600, fontFamily: 'var(--font-sans)' }}>
            {v}%
          </text>
        ))}
      </svg>

      {/* The beam */}
      {sweep && animated && <div className="radar-sweep absolute rounded-full pointer-events-none" style={{ inset: `${((CENTER - RIM) / VIEW) * 100}%` }} aria-hidden />}

      {/* Every university as a fine dot, the route and the applicant */}
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} className="absolute inset-0 w-full h-full" aria-hidden>
        {selected && (
          <defs>
            <linearGradient id={`${uid}-route`} gradientUnits="userSpaceOnUse" x1={CENTER} y1={CENTER} x2={selected.x} y2={selected.y}>
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.2" />
              <stop offset="100%" stopColor={`var(--tier-${selected.tier.toLowerCase()})`} />
            </linearGradient>
          </defs>
        )}

        {selected && phase === 'settled' && <path key={selected.id} d={route} pathLength={1} fill="none" stroke={`url(#${uid}-route)`} strokeWidth={1.6 * k} strokeLinecap="round" className="radar-route" style={routeStyle} pointerEvents="none" />}

        {points.map((p, i) => {
          const dim = dimIds?.has(p.id);
          const r = 2.7 * k;
          return (
            <g
              key={p.id}
              className="radar-node"
              style={{ transform: out ? `translate(${p.x}px, ${p.y}px)` : `translate(${CENTER}px, ${CENTER}px)`, opacity: out ? (dim ? 0.16 : 0.85) : 0, ['--i' as string]: i, cursor: onSelect ? 'pointer' : undefined }}
              onClick={onSelect ? () => onSelect(p.id) : undefined}
              onMouseEnter={() => setHovered(p.id)}
              onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
            >
              <circle r={10 * k} fill="transparent" />
              <circle className="radar-dot-mark" r={r} fill={`var(--tier-${p.tier.toLowerCase()})`} style={{ ['--r-hover' as string]: `${r * 1.7}px` }} />
            </g>
          );
        })}

        <g pointerEvents="none">
          <circle cx={CENTER} cy={CENTER} r={(coreR + 7) * k} fill="none" stroke="#ffffff" strokeOpacity="0.06" strokeWidth={k} />
          <circle cx={CENTER} cy={CENTER} r={coreR * k} fill="#0f121b" stroke="#ffffff" strokeOpacity="0.2" strokeWidth={k} />
          <BrandMark nested className="" color="#ffffff" capColor="#9cb0ee" x={CENTER - (logoW / 2) * k} y={CENTER - (logoH / 2) * k} width={logoW * k} height={logoH * k} />
        </g>
      </svg>

      {/* Emblems of the key universities: the controls of the chart */}
      <div className="absolute inset-0 pointer-events-none" role="group" aria-label={ariaLabel}>
        {crests.map(({ p, size, caption, align }, i) => {
          const isSelected = p.id === selectedId;
          const style = {
            left: out ? `${(p.x / VIEW) * 100}%` : '50%',
            top: out ? `${(p.y / VIEW) * 100}%` : '50%',
            width: size,
            height: size,
            ['--tone' as string]: `var(--tier-${p.tier.toLowerCase()})`,
            ['--i' as string]: i,
          } as React.CSSProperties;
          const body = (
            <>
              <UniversityCrest uni={p.uni} size={Math.round(size * 0.66)} framed={false} rounded="rounded-none" />
              {caption && (
                <span className="radar-caption" style={align === 'center' ? undefined : align === 'start' ? { left: 0, transform: 'none' } : { left: 'auto', right: 0, transform: 'none' }}>
                  {uniShort(p.uni)}
                  <b>{p.probability}%</b>
                </span>
              )}
            </>
          );
          return onSelect ? (
            <button
              key={p.id}
              type="button"
              className="radar-crest pointer-events-auto"
              style={style}
              data-selected={isSelected}
              aria-pressed={isSelected}
              aria-label={t('radar.node', { name: uniShort(p.uni), n: p.probability, tier: t(`uni.tier.${p.tier}`) })}
              onClick={() => onSelect(p.id)}
              onMouseEnter={() => setHovered(p.id)}
              onMouseLeave={() => setHovered((h) => (h === p.id ? null : h))}
            >
              {body}
            </button>
          ) : (
            <span key={p.id} className="radar-crest" style={style} data-selected={isSelected} aria-hidden>
              {body}
            </span>
          );
        })}

        {pill && (
          <span
            className="radar-pill"
            aria-hidden
            style={{
              left: `${(pill.p.x / VIEW) * 100}%`,
              top: pillBelow ? `calc(${(pill.p.y / VIEW) * 100}% + ${pill.offset}px)` : `calc(${(pill.p.y / VIEW) * 100}% - ${pill.offset}px)`,
              transform: pillBelow ? 'translate(-50%, 10px)' : undefined,
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: `var(--tier-${pill.p.tier.toLowerCase()})` }} />
            {uniShort(pill.p.uni)}
            <span className="tabular-nums" style={{ color: `color-mix(in srgb, var(--tier-${pill.p.tier.toLowerCase()}) 55%, white)` }}>
              {pill.p.probability}%
            </span>
          </span>
        )}
      </div>

      {sweep && animated && (
        <button
          type="button"
          onClick={() => setUserPaused((v) => !v)}
          aria-pressed={userPaused}
          aria-label={t(userPaused ? 'radar.play' : 'radar.pause')}
          title={t(userPaused ? 'radar.play' : 'radar.pause')}
          className="absolute right-0 bottom-0 w-9 h-9 rounded-full flex items-center justify-center text-[var(--muted)] bg-[rgb(12_15_23/0.7)] border border-white/10 backdrop-blur-sm hover:text-white hover:border-white/25 transition-colors"
        >
          {userPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
};
