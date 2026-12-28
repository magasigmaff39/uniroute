// Charts of the admin panel, drawn in plain SVG/HTML: a stat tile, a single-series trend (line with a light wash,
// crosshair and tooltip on hover and on the keyboard) and ranked bars. One series per chart, so no legend box —
// the card title names it; every value is also in the table view or printed beside its bar.
import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { formatDate } from '../planner/ui';
import { useElementWidth } from '../../hooks/useElementWidth';
import { formatCount } from './format';

/** The next clean number at or above v (1, 2, 2.5, 5 × 10ⁿ), for the top of an axis. */
function niceCeil(v: number) {
  if (v <= 1) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * exp;
}

type Tone = 'series' | 'critical';
const toneVar = (tone: Tone) => (tone === 'critical' ? 'var(--viz-critical)' : 'var(--viz-series)');

// ---------------------------------------------------------------------------------------------------- stat tile

export const Stat: React.FC<{
  label: string;
  value: string;
  sub?: React.ReactNode;
  /** A state icon beside the value (status colours always come with an icon and the label) */
  status?: { icon: LucideIcon; tone: 'warning' | 'critical' | 'good'; label: string };
  onClick?: () => void;
}> = ({ label, value, sub, status, onClick }) => {
  const statusCls = status?.tone === 'critical' ? 'text-rose-600 dark:text-rose-300' : status?.tone === 'warning' ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-300';
  const body = (
    <>
      <p className="text-xs text-slate-500 dark:text-zinc-400">{label}</p>
      <p className="mt-1.5 flex items-center gap-2 text-[26px] leading-none font-semibold tracking-[-0.01em] text-slate-950 dark:text-white">
        {value}
        {status && (
          <span className={`inline-flex items-center ${statusCls}`} title={status.label}>
            <status.icon className="w-4 h-4" aria-hidden />
            <span className="sr-only">{status.label}</span>
          </span>
        )}
      </p>
      {sub && <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 leading-snug">{sub}</p>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="ar-card ar-card-interactive p-4 text-left min-w-0">
      {body}
    </button>
  ) : (
    <div className="ar-card p-4 min-w-0">{body}</div>
  );
};

// ---------------------------------------------------------------------------------------------------- trend

export interface TrendPoint {
  day: string;
  value: number;
}

const PLOT_H = 112;
const AXIS_H = 22;
const TOP = 8;
const LEFT = 40;
const RIGHT = 10;

/**
 * Daily values of one measure as a 2px line over a 10% wash. The pointer (or ← → on the focused chart) snaps a
 * crosshair to the nearest day; the tooltip leads with the value. `detail` adds lines for that day.
 */
export const TrendChart: React.FC<{
  points: TrendPoint[];
  lang: string;
  label: string;
  tone?: Tone;
  format?: (n: number) => string;
  detail?: (index: number) => string | null;
  emptyText?: string;
  keysHint: string;
}> = ({ points, lang, label, tone = 'series', format = (n) => formatCount(n, lang), detail, emptyText, keysHint }) => {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const peak = points.reduce((m, p) => Math.max(m, p.value), 0);
  const max = niceCeil(peak);
  const ticks = Number.isInteger(max / 2) ? [0, max / 2, max] : [0, max];
  const plotW = Math.max(0, width - LEFT - RIGHT);
  const x = (i: number) => (n <= 1 ? LEFT + plotW / 2 : LEFT + (i * plotW) / (n - 1));
  const y = (v: number) => TOP + PLOT_H - (v / max) * PLOT_H;
  const color = toneVar(tone);
  const day = (i: number) => formatDate(points[i].day, lang, { day: 'numeric', month: 'short' });

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const area = n > 1 ? `${line} L${x(n - 1).toFixed(1)} ${TOP + PLOT_H} L${x(0).toFixed(1)} ${TOP + PLOT_H} Z` : '';

  const pick = (clientX: number, el: Element) => {
    if (!n) return;
    const px = clientX - el.getBoundingClientRect().left;
    const i = n <= 1 ? 0 : Math.round(((px - LEFT) / Math.max(1, plotW)) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!n) return;
    const cur = active ?? n - 1;
    const next = e.key === 'ArrowLeft' ? cur - 1 : e.key === 'ArrowRight' ? cur + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (next === null) return;
    e.preventDefault();
    setActive(Math.min(n - 1, Math.max(0, next)));
  };

  const xLabels = n ? (n > 2 && width > 340 ? [0, Math.floor((n - 1) / 2), n - 1] : n > 1 ? [0, n - 1] : [0]) : [];
  const tipLeft = active === null ? 0 : x(active);
  const tipOnLeft = active !== null && tipLeft > width - 150;
  const extra = active !== null && detail ? detail(active) : null;
  const total = points.reduce((s, p) => s + p.value, 0);

  return (
    <div
      ref={ref}
      className="ar-trend"
      role="group"
      tabIndex={n ? 0 : -1}
      aria-label={`${label}. ${keysHint}`}
      onKeyDown={onKeyDown}
      onFocus={() => setActive((a) => a ?? (n ? n - 1 : null))}
      onBlur={() => setActive(null)}
    >
      {width > 0 && (
        <svg width={width} height={TOP + PLOT_H + AXIS_H} role="img" aria-label={label} onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setActive(null)} className="block select-none">
          {ticks.map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--viz-axis)' : 'var(--viz-grid)'} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={LEFT - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-[var(--muted)] text-[11px] tabular-nums">
                {format(v)}
              </text>
            </g>
          ))}
          {area && <path d={area} fill={color} fillOpacity={0.1} />}
          {n > 1 && <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
          {n > 0 && <circle cx={x(n - 1)} cy={y(points[n - 1].value)} r={4} fill={color} stroke="var(--surface-raised)" strokeWidth={2} />}
          {active !== null && (
            <g aria-hidden>
              <line x1={x(active)} x2={x(active)} y1={TOP} y2={TOP + PLOT_H} stroke="var(--viz-axis)" strokeWidth={1} shapeRendering="crispEdges" />
              <circle cx={x(active)} cy={y(points[active].value)} r={4.5} fill={color} stroke="var(--surface-raised)" strokeWidth={2} />
            </g>
          )}
          {xLabels.map((i, k) => (
            <text key={i} x={x(i)} y={TOP + PLOT_H + 16} textAnchor={n === 1 ? 'middle' : k === 0 ? 'start' : k === xLabels.length - 1 ? 'end' : 'middle'} className="fill-[var(--muted)] text-[11px]">
              {day(i)}
            </text>
          ))}
          {total === 0 && emptyText && (
            <text x={LEFT + plotW / 2} y={TOP + PLOT_H / 2} textAnchor="middle" className="fill-[var(--muted)] text-xs">
              {emptyText}
            </text>
          )}
        </svg>
      )}
      {active !== null && width > 0 && (
        <div className="ar-trend-tip" style={tipOnLeft ? { right: width - tipLeft + 10 } : { left: tipLeft + 10 }} aria-hidden>
          <p className="font-semibold text-slate-950 dark:text-white">
            <span className="ar-trend-key" style={{ background: color }} />
            {format(points[active].value)}
          </p>
          <p className="text-slate-500 dark:text-zinc-400">{day(active)}</p>
          {extra && <p className="text-slate-500 dark:text-zinc-400">{extra}</p>}
        </div>
      )}
      <span className="sr-only" aria-live="polite">
        {active !== null ? `${day(active)}: ${format(points[active].value)}${extra ? `, ${extra}` : ''}` : ''}
      </span>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------- ranked bars

export interface RankItem {
  key: string;
  label: React.ReactNode;
  value: number;
  /** Shown after the value in the row, e.g. the number of calls next to the tokens */
  note?: string;
}

/** One measure across categories, largest first, one hue; each row prints its value, so nothing hides in a tooltip. */
export const RankedBars: React.FC<{ items: RankItem[]; format: (n: number) => string; empty: string; limit?: number }> = ({ items, format, empty, limit = 8 }) => {
  const rows = [...items].sort((a, b) => b.value - a.value).slice(0, limit);
  const max = rows[0]?.value || 0;
  if (!rows.length || max === 0) return <p className="text-sm text-slate-500 dark:text-zinc-400">{empty}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="ar-rank-row">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-slate-700 dark:text-zinc-200">{r.label}</span>
            <span className="shrink-0 tabular-nums font-medium text-slate-900 dark:text-white">
              {format(r.value)}
              {r.note && <span className="font-normal text-slate-500 dark:text-zinc-400"> · {r.note}</span>}
            </span>
          </div>
          <div className="mt-1.5 ar-rank-bar" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%` }} aria-hidden />
        </li>
      ))}
    </ul>
  );
};
